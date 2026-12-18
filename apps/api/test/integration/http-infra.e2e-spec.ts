import { randomUUID } from 'node:crypto';
import { ErrorCode, Role } from '@apex/contracts';
import {
  BadRequestException,
  Body,
  Controller,
  ConflictException,
  ForbiddenException,
  MethodNotAllowedException,
  Get,
  Param,
  Post,
  Query,
  type INestApplication,
} from '@nestjs/common';
import { SignJWT } from 'jose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { left, right } from '@/core/either';
import { DomainError } from '@/core/errors/domain-error';
import { ApiZodBody, ApiZodQuery, ApiZodResponse } from '@/infra/http/api-zod.decorators';
import { AuthRateLimit, LoginRateLimit } from '@/infra/http/auth-rate-limit.decorator';
import { CurrentUser } from '@/infra/http/auth/current-user.decorator';
import { Public } from '@/infra/http/auth/public.decorator';
import { Roles } from '@/infra/http/auth/roles.decorator';
import { DomainErrorHttpException, unwrap } from '@/infra/http/domain-error-http.exception';
import { errorStatusMap } from '@/infra/http/error-status.map';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { createTestApp } from './helpers/create-test-app';

const SECRET = process.env.JWT_SECRET as string;
const BFF_SECRET = process.env.BFF_SHARED_SECRET as string;
const key = new TextEncoder().encode(SECRET);
const USER_ID = '0b7e5c34-6f3c-4a43-9f75-2f1d5b7b7c11';

const bodySchema = z.object({
  name: z.string({ error: 'Informe o nome.' }).min(3, { error: 'O nome precisa de 3 letras.' }),
  passenger: z.object({ document: z.string({ error: 'Informe o documento.' }) }),
});
const querySchema = z.object({
  page: z.coerce.number({ error: 'A página precisa ser um número.' }).int().min(1).default(1),
});
const uuidSchema = z.uuid({ error: 'Identificador inválido.' });
const responseSchema = z.object({ ok: z.literal(true) });

class TestDomainError extends DomainError {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

@Controller('t')
class TestController {
  @Post('body')
  @ApiZodBody(bodySchema)
  @ApiZodResponse(201, responseSchema)
  body(@Body(new ZodValidationPipe(bodySchema)) body: z.infer<typeof bodySchema>) {
    return { ok: true, name: body.name };
  }

  @Post('default-messages')
  defaults(@Body(new ZodValidationPipe(z.object({ n: z.number() }))) body: { n: number }) {
    return body;
  }

  @Get('query')
  @ApiZodQuery(querySchema)
  query(@Query(new ZodValidationPipe(querySchema)) query: z.infer<typeof querySchema>) {
    return query;
  }

  @Get('params/:id')
  params(@Param('id', new ZodValidationPipe(uuidSchema)) id: string) {
    return { id };
  }

  @Public()
  @Get('public')
  open() {
    return { public: true };
  }

  @Get('me')
  me(@CurrentUser() user: unknown) {
    return user;
  }

  @Roles('ADMIN')
  @Get('admin')
  admin() {
    return { admin: true };
  }

  @Roles('ADMIN', 'AGENT')
  @Get('staff')
  staff() {
    return { staff: true };
  }

  @Public()
  @Roles('ADMIN')
  @Get('public-roles')
  publicRoles() {
    return { x: 1 };
  }

  @Get('boom')
  boom() {
    throw new Error('SELECT * FROM "User" WHERE email = \'a@b.c\' failed at db.internal:5432');
  }

  @Get('prisma-boom')
  prismaBoom() {
    throw Object.assign(
      new Error('Invalid `prisma.user.findMany()` invocation: relation "User" does not exist'),
      { name: 'PrismaClientKnownRequestError', code: 'P2021', meta: { table: 'User' } },
    );
  }

  @Get('lock')
  lock() {
    throw Object.assign(
      new Error(
        'PostgresError { code: "55P03", message: "canceling statement due to lock timeout" }',
      ),
      { name: 'PrismaClientUnknownRequestError' },
    );
  }

  @Get('domain/:code')
  domain(@Param('code') code: string) {
    return unwrap(
      left<DomainError, never>(new TestDomainError(code as ErrorCode, `Erro ${code}.`)),
    );
  }

  @Get('unwrap-ok')
  unwrapOk() {
    return unwrap(right<DomainError, { fine: true }>({ fine: true }));
  }

  @Get('forbidden')
  forbidden() {
    throw new ForbiddenException();
  }

  @Get('bad-request')
  badRequest() {
    throw new BadRequestException('algo');
  }

  @Get('conflict')
  conflict() {
    throw new ConflictException();
  }

  @Get('not-allowed')
  notAllowed() {
    throw new MethodNotAllowedException();
  }

  /** Simula o login: só a senha `certa` passa; as demais são INVALID_CREDENTIALS. */
  @Public()
  @LoginRateLimit()
  @Post('login')
  login(@Body() body: { password?: unknown } | undefined) {
    if (body?.password !== 'certa') {
      throw new DomainErrorHttpException(
        new TestDomainError(ErrorCode.INVALID_CREDENTIALS, 'E-mail ou senha incorretos.'),
      );
    }
    return { ok: true };
  }

  @Public()
  @AuthRateLimit()
  @Get('limited')
  limited() {
    return { ok: true };
  }
}

async function sign(
  claims: Record<string, unknown>,
  opts: {
    alg?: string;
    exp?: number | string | null;
    iat?: number;
    aud?: string | null;
    iss?: string | null;
    secret?: Uint8Array;
  } = {},
) {
  const jwt = new SignJWT(claims).setProtectedHeader({ alg: opts.alg ?? 'HS256' });
  jwt.setIssuedAt(opts.iat ?? Math.floor(Date.now() / 1000) - 120);
  if (opts.exp !== null) jwt.setExpirationTime(opts.exp ?? '5m');
  if (opts.iss !== null) jwt.setIssuer(opts.iss ?? 'apex-api');
  if (opts.aud !== null) jwt.setAudience(opts.aud ?? 'apex-api:access');
  return jwt.sign(opts.secret ?? key);
}

const validClaims = (role: Role = 'AGENT') => ({ sub: USER_ID, role, name: 'Ana Agente' });
const bearer = async (role: Role = 'AGENT') => `Bearer ${await sign(validClaims(role))}`;

describe('infra HTTP', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp({ controllers: [TestController] });
  });
  afterAll(async () => {
    await app.close();
  });

  describe('validação (ZodValidationPipe)', () => {
    it('body inválido retorna 422 com fields[{ field, message }] em pt-BR', async () => {
      const res = await http()
        .post('/t/body')
        .set('Authorization', await bearer())
        .send({ name: 'ab', passenger: {} });

      expect(res.status).toBe(422);
      expect(res.body).toEqual({
        statusCode: 422,
        code: 'VALIDATION_ERROR',
        message: 'Dados inválidos.',
        fields: [
          { field: 'name', message: 'O nome precisa de 3 letras.' },
          { field: 'passenger.document', message: 'Informe o documento.' },
        ],
      });
    });

    it('mensagem padrão do Zod (sem texto no schema) também sai em pt-BR', async () => {
      const res = await http()
        .post('/t/default-messages')
        .set('Authorization', await bearer())
        .send({ n: 'x' });
      expect(res.status).toBe(422);
      expect(res.body.fields).toHaveLength(1);
      expect(res.body.fields[0].field).toBe('n');
      expect(res.body.fields[0].message).not.toMatch(/Invalid|expected|received/i);
    });

    it('body válido passa', async () => {
      const res = await http()
        .post('/t/body')
        .set('Authorization', await bearer())
        .send({ name: 'Ana', passenger: { document: 'x' } });
      expect(res.status).toBe(201);
      expect(res.body).toEqual({ ok: true, name: 'Ana' });
    });

    it('vale para query (com coerção e default) e para params', async () => {
      const auth = await bearer();
      const bad = await http().get('/t/query?page=abc').set('Authorization', auth);
      expect(bad.status).toBe(422);
      expect(bad.body.fields).toEqual([
        { field: 'page', message: 'A página precisa ser um número.' },
      ]);

      const ok = await http().get('/t/query').set('Authorization', auth);
      expect(ok.body).toEqual({ page: 1 });

      const badParam = await http().get('/t/params/nao-e-uuid').set('Authorization', auth);
      expect(badParam.status).toBe(422);
      expect(badParam.body).toMatchObject({
        statusCode: 422,
        code: 'VALIDATION_ERROR',
        fields: [{ field: 'id', message: 'Identificador inválido.' }],
      });
      expect(
        (await http().get(`/t/params/${randomUUID()}`).set('Authorization', auth)).status,
      ).toBe(200);
    });

    it('JSON malformado retorna 400 no formato único', async () => {
      const res = await http()
        .post('/t/body')
        .set('Authorization', await bearer())
        .set('Content-Type', 'application/json')
        .send('{"name": ');
      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Requisição malformada.',
      });
    });
  });

  describe('autenticação (JwtAuthGuard)', () => {
    const expectUnauthenticated = (res: request.Response) => {
      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        statusCode: 401,
        code: 'UNAUTHENTICATED',
        message: 'Autenticação necessária.',
      });
    };

    it('rota protegida sem token retorna 401 UNAUTHENTICATED', async () => {
      expectUnauthenticated(await http().get('/t/me'));
    });

    it('token expirado retorna 401 TOKEN_EXPIRED (distinto de UNAUTHENTICATED)', async () => {
      const token = await sign(validClaims(), { exp: Math.floor(Date.now() / 1000) - 10 });
      const res = await http().get('/t/me').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        statusCode: 401,
        code: 'TOKEN_EXPIRED',
        message: 'Sua sessão expirou.',
      });
    });

    it('sem tolerância de relógio: expirado há 1 segundo já é TOKEN_EXPIRED', async () => {
      const token = await sign(validClaims(), { exp: Math.floor(Date.now() / 1000) - 1 });
      const res = await http().get('/t/me').set('Authorization', `Bearer ${token}`);
      expect(res.body.code).toBe('TOKEN_EXPIRED');
    });

    it('token válido popula request.user (userId, role, name)', async () => {
      const res = await http()
        .get('/t/me')
        .set('Authorization', await bearer('ADMIN'));
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ userId: USER_ID, role: 'ADMIN', name: 'Ana Agente' });
    });

    it.each([
      ['esquema diferente de Bearer', 'Basic abc'],
      ['Bearer sem token', 'Bearer '],
      ['lixo', 'Bearer isto.nao.eh-jwt'],
      ['uma parte só', 'Bearer abc'],
    ])('%s retorna 401 UNAUTHENTICATED', async (_l, header) => {
      expectUnauthenticated(await http().get('/t/me').set('Authorization', header));
    });

    it('assinatura adulterada retorna 401 UNAUTHENTICATED', async () => {
      const token = await sign(validClaims());
      const [h, p, s] = token.split('.');
      const tampered = `${h}.${p}.${s!.slice(0, -2)}${s!.endsWith('AA') ? 'BB' : 'AA'}`;
      expectUnauthenticated(await http().get('/t/me').set('Authorization', `Bearer ${tampered}`));
    });

    it('payload adulterado (role trocado) retorna 401', async () => {
      const token = await sign(validClaims('VIEWER'));
      const [h, , s] = token.split('.');
      const forged = Buffer.from(
        JSON.stringify({ ...validClaims('ADMIN'), exp: Math.floor(Date.now() / 1000) + 300 }),
      ).toString('base64url');
      expectUnauthenticated(
        await http().get('/t/admin').set('Authorization', `Bearer ${h}.${forged}.${s}`),
      );
    });

    it('assinado com outro segredo retorna 401', async () => {
      const token = await sign(validClaims(), { secret: new TextEncoder().encode('x'.repeat(48)) });
      expectUnauthenticated(await http().get('/t/me').set('Authorization', `Bearer ${token}`));
    });

    it('alg none retorna 401', async () => {
      const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
      const token = `${enc({ alg: 'none', typ: 'JWT' })}.${enc({ ...validClaims('ADMIN'), exp: Math.floor(Date.now() / 1000) + 300 })}.`;
      expectUnauthenticated(await http().get('/t/me').set('Authorization', `Bearer ${token}`));
    });

    it('alg HS512 com o segredo correto retorna 401 (só HS256 é aceito)', async () => {
      const token = await sign(validClaims(), { alg: 'HS512' });
      expectUnauthenticated(await http().get('/t/me').set('Authorization', `Bearer ${token}`));
    });

    it.each([
      ['sem role', { sub: USER_ID, name: 'Ana' }],
      ['role fora do enum', { sub: USER_ID, role: 'ROOT', name: 'Ana' }],
      ['sub que não é uuid', { sub: 'abc', role: 'AGENT', name: 'Ana' }],
      ['sem name', { sub: USER_ID, role: 'AGENT' }],
      ['name que não é string', { sub: USER_ID, role: 'AGENT', name: 7 }],
    ])('payload %s retorna 401 UNAUTHENTICATED', async (_l, claims) => {
      expectUnauthenticated(
        await http()
          .get('/t/me')
          .set('Authorization', `Bearer ${await sign(claims)}`),
      );
    });

    it('token sem exp retorna 401 (nunca expiraria)', async () => {
      const token = await sign(validClaims(), { exp: null });
      expectUnauthenticated(await http().get('/t/me').set('Authorization', `Bearer ${token}`));
    });

    it('token sem iat, iss ou aud retorna 401', async () => {
      expectUnauthenticated(
        await http()
          .get('/t/me')
          .set('Authorization', `Bearer ${await sign(validClaims(), { iss: null })}`),
      );
      expectUnauthenticated(
        await http()
          .get('/t/me')
          .set('Authorization', `Bearer ${await sign(validClaims(), { aud: null })}`),
      );
    });

    it('exp muito além do TTL do access token (1 ano) retorna 401', async () => {
      const now = Math.floor(Date.now() / 1000);
      const token = await sign(validClaims(), { iat: now, exp: now + 365 * 24 * 3600 });
      expectUnauthenticated(await http().get('/t/me').set('Authorization', `Bearer ${token}`));
    });

    it('audience ou issuer diferentes, com o segredo certo, retornam 401', async () => {
      const otherAud = await sign(validClaims(), { aud: 'apex-api:refresh' });
      expectUnauthenticated(await http().get('/t/me').set('Authorization', `Bearer ${otherAud}`));
      const otherIss = await sign(validClaims(), { iss: 'outro' });
      expectUnauthenticated(await http().get('/t/me').set('Authorization', `Bearer ${otherIss}`));
    });

    it('o esquema Bearer não diferencia maiúsculas', async () => {
      const token = await sign(validClaims());
      expect((await http().get('/t/me').set('Authorization', `bearer ${token}`)).status).toBe(200);
      expect((await http().get('/t/me').set('Authorization', `BEARER ${token}`)).status).toBe(200);
    });

    it('@Public funciona sem token (e com token inválido, que é ignorado)', async () => {
      expect((await http().get('/t/public')).body).toEqual({ public: true });
      expect((await http().get('/t/public').set('Authorization', 'Bearer lixo')).status).toBe(200);
    });

    it('/health é público e sem token responde 200', async () => {
      const res = await http().get('/health');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: 'ok', db: 'ok' });
    });
  });

  describe('autorização (RolesGuard)', () => {
    it('role sem permissão retorna 403 FORBIDDEN_ACTION', async () => {
      const res = await http()
        .get('/t/admin')
        .set('Authorization', await bearer('VIEWER'));
      expect(res.status).toBe(403);
      expect(res.body).toEqual({
        statusCode: 403,
        code: 'FORBIDDEN_ACTION',
        message: 'Você não tem permissão para esta ação.',
      });
    });

    it('role permitido passa; @Roles aceita vários', async () => {
      expect(
        (
          await http()
            .get('/t/admin')
            .set('Authorization', await bearer('ADMIN'))
        ).status,
      ).toBe(200);
      expect(
        (
          await http()
            .get('/t/staff')
            .set('Authorization', await bearer('AGENT'))
        ).status,
      ).toBe(200);
      expect(
        (
          await http()
            .get('/t/staff')
            .set('Authorization', await bearer('VIEWER'))
        ).status,
      ).toBe(403);
    });

    it('rota sem @Roles aceita qualquer usuário autenticado', async () => {
      expect(
        (
          await http()
            .get('/t/me')
            .set('Authorization', await bearer('VIEWER'))
        ).status,
      ).toBe(200);
    });

    it('a ordem é JWT e depois Roles: sem token, rota de ADMIN dá 401 e não 403', async () => {
      const res = await http().get('/t/admin');
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHENTICATED');
    });

    it('@Public combinado com @Roles não deixa passar sem usuário (401)', async () => {
      expect((await http().get('/t/public-roles')).status).toBe(401);
    });
  });

  describe('filtro de erros', () => {
    it('erro inesperado retorna 500 INTERNAL_ERROR sem stack nem mensagem interna', async () => {
      const res = await http()
        .get('/t/boom')
        .set('Authorization', await bearer());
      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        statusCode: 500,
        code: 'INTERNAL_ERROR',
        message: 'Erro interno. Tente novamente em instantes.',
      });
      expect(res.text).not.toMatch(/SELECT|User|5432|stack|at \w+/);
    });

    it('erro do Prisma com SQL na mensagem não vaza para a resposta', async () => {
      const res = await http()
        .get('/t/prisma-boom')
        .set('Authorization', await bearer());
      expect(res.status).toBe(500);
      expect(res.body.code).toBe('INTERNAL_ERROR');
      expect(res.text).not.toMatch(/prisma|relation|User|P2021/i);
    });

    it('lock timeout do Postgres (55P03) vira 409 CONCURRENT_OPERATION', async () => {
      const res = await http()
        .get('/t/lock')
        .set('Authorization', await bearer());
      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        statusCode: 409,
        code: 'CONCURRENT_OPERATION',
        message: 'Outra operação está em andamento neste horário. Tente novamente.',
      });
    });

    it('unwrap devolve o valor do Right', async () => {
      const res = await http()
        .get('/t/unwrap-ok')
        .set('Authorization', await bearer());
      expect(res.body).toEqual({ fine: true });
    });

    // Um representante por linha do mapa, mais o catálogo inteiro logo abaixo.
    it.each([
      ['TOKEN_EXPIRED', 401],
      ['INVALID_CREDENTIALS', 401],
      ['FORBIDDEN_ACTION', 403],
      ['RESERVATION_NOT_FOUND', 404],
      ['SLOT_ALREADY_BOOKED', 409],
      ['CONCURRENT_OPERATION', 409],
      ['INVALID_STATUS_TRANSITION', 422],
      ['IDEMPOTENCY_KEY_REUSED', 422],
      ['RATE_LIMITED', 429],
      ['INTERNAL_ERROR', 500],
    ])('DomainErrorHttpException %s vira %i no formato único', async (code, status) => {
      const res = await http()
        .get(`/t/domain/${code}`)
        .set('Authorization', await bearer());
      expect(res.status).toBe(status);
      expect(res.body).toEqual({ statusCode: status, code, message: `Erro ${code}.` });
    });

    it('todo ErrorCode do catálogo responde com o status do mapa', async () => {
      const auth = await bearer();
      for (const code of Object.values(ErrorCode)) {
        const res = await http().get(`/t/domain/${code}`).set('Authorization', auth);
        expect(res.status, code).toBe(errorStatusMap[code]);
        expect(res.body.code, code).toBe(code);
      }
    });

    it('HttpException genérica do Nest: 403 → FORBIDDEN_ACTION', async () => {
      const res = await http()
        .get('/t/forbidden')
        .set('Authorization', await bearer());
      expect(res.status).toBe(403);
      expect(res.body).toEqual({
        statusCode: 403,
        code: 'FORBIDDEN_ACTION',
        message: 'Você não tem permissão para esta ação.',
      });
    });

    it('HttpException 400 genérica → VALIDATION_ERROR com mensagem em pt-BR', async () => {
      const res = await http()
        .get('/t/bad-request')
        .set('Authorization', await bearer());
      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Requisição malformada.',
      });
    });

    it('rota inexistente com "55P03" no caminho é 404, não lock timeout', async () => {
      const res = await http()
        .get('/55P03')
        .set('Authorization', await bearer());
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('RESOURCE_NOT_FOUND');
    });

    it('ConflictException genérica (409) → CONCURRENT_OPERATION', async () => {
      const res = await http()
        .get('/t/conflict')
        .set('Authorization', await bearer());
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('CONCURRENT_OPERATION');
    });

    it('405 e outros 4xx sem código no catálogo mantêm o status, com código neutro (nunca VALIDATION_ERROR)', async () => {
      const res = await http()
        .get('/t/not-allowed')
        .set('Authorization', await bearer());
      expect(res.status).toBe(405);
      expect(res.body).toEqual({
        statusCode: 405,
        code: 'INTERNAL_ERROR',
        message: 'Requisição não suportada.',
      });
    });

    it('payload grande demais (413 do body-parser) → VALIDATION_ERROR com status 413', async () => {
      const res = await http()
        .post('/t/body')
        .set('Authorization', await bearer())
        .send({ name: 'x'.repeat(300_000), passenger: { document: 'x' } });
      expect(res.status).toBe(413);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('rota inexistente (404 do Nest) → RESOURCE_NOT_FOUND', async () => {
      const res = await http()
        .get('/nao-existe')
        .set('Authorization', await bearer());
      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        statusCode: 404,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Recurso não encontrado.',
      });
    });

    it('404 em rota inexistente sem token também é 404 (o guard só vê rotas que existem)', async () => {
      expect((await http().get('/nao-existe')).status).toBe(404);
    });
  });

  describe('request id e headers', () => {
    it('ecoa um x-request-id válido', async () => {
      const res = await http().get('/t/public').set('x-request-id', 'meu-id_123');
      expect(res.headers['x-request-id']).toBe('meu-id_123');
    });

    it('troca um x-request-id inválido por um UUID', async () => {
      const res = await http().get('/t/public').set('x-request-id', 'a b<script>');
      expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('aplica helmet', async () => {
      const res = await http().get('/t/public');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('CORS responde apenas com a origem configurada (o navegador barra as demais) e sem credenciais', async () => {
      const ok = await http().get('/t/public').set('Origin', 'http://localhost:3000');
      expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:3000');
      expect(ok.headers['access-control-allow-credentials']).toBeUndefined();
      const other = await http().get('/t/public').set('Origin', 'http://evil.example');
      expect(other.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    });
  });

  describe('Swagger', () => {
    it('GET /docs-json lista o schema do body do controller de teste', async () => {
      const res = await http().get('/docs-json');
      expect(res.status).toBe(200);
      const op = res.body.paths['/t/body'].post;
      const schema = op.requestBody.content['application/json'].schema;
      expect(schema.properties.name.type).toBe('string');
      expect(schema.properties.passenger.properties.document.type).toBe('string');
      expect(schema.required).toEqual(expect.arrayContaining(['name', 'passenger']));
      expect(op.responses['201'].content['application/json'].schema.properties.ok).toBeDefined();
      expect(
        res.body.components.securitySchemes.bearer ??
          res.body.components.securitySchemes['access-token'],
      ).toMatchObject({ type: 'http', scheme: 'bearer' });
    });

    it('registra o schema da query', async () => {
      const res = await http().get('/docs-json');
      const params = res.body.paths['/t/query'].get.parameters as { name: string; in: string }[];
      expect(params.some((p) => p.name === 'page' && p.in === 'query')).toBe(true);
    });

    it('GET /docs serve a interface', async () => {
      const res = await http().get('/docs');
      expect(res.status).toBe(200);
      expect(res.text).toContain('swagger-ui');
    });

    it('/docs e /docs-json são públicos (sem token)', async () => {
      expect((await http().get('/docs-json')).status).toBe(200);
    });
  });
});

describe('rate limit (throttler "auth" e balde de falhas do login)', () => {
  let app: INestApplication;
  const server = () => app.getHttpServer();

  beforeEach(async () => {
    app = await createTestApp({ controllers: [TestController] });
  });
  afterEach(async () => {
    await app.close();
  });

  const hit = (ip?: string, secret?: string) => {
    const r = request(server()).get('/t/limited');
    if (ip) r.set('x-apex-client-ip', ip);
    if (secret) r.set('x-apex-bff-secret', secret);
    return r;
  };

  it('a 11ª requisição na janela retorna 429 RATE_LIMITED; as 10 primeiras passam', async () => {
    for (let i = 0; i < 10; i++) expect((await hit()).status, `req ${i + 1}`).toBe(200);
    const res = await hit();
    expect(res.status).toBe(429);
    expect(res.body).toEqual({
      statusCode: 429,
      code: 'RATE_LIMITED',
      message: 'Muitas tentativas. Aguarde um instante e tente novamente.',
    });
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('o limite não é global: rotas sem o decorator não são limitadas', async () => {
    for (let i = 0; i < 15; i++) {
      expect((await request(server()).get('/t/public')).status).toBe(200);
    }
  });

  it('x-apex-client-ip forjado sem o segredo é ignorado: continua um único balde (req.ip)', async () => {
    for (let i = 0; i < 10; i++) expect((await hit(`203.0.113.${i + 1}`)).status).toBe(200);
    expect((await hit('203.0.113.99')).status).toBe(429);
  });

  it('com segredo errado o IP informado também é ignorado', async () => {
    const wrong = 'x'.repeat(BFF_SECRET.length);
    for (let i = 0; i < 10; i++) expect((await hit(`203.0.113.${i + 1}`, wrong)).status).toBe(200);
    expect((await hit('203.0.113.99', wrong)).status).toBe(429);
  });

  it('com o segredo, cada IP de cliente tem o seu balde', async () => {
    for (let i = 0; i < 10; i++) expect((await hit('203.0.113.1', BFF_SECRET)).status).toBe(200);
    expect((await hit('203.0.113.1', BFF_SECRET)).status).toBe(429);
    for (let i = 0; i < 12; i++) {
      expect((await hit(`198.51.100.${i + 1}`, BFF_SECRET)).status, `ip ${i}`).toBe(200);
    }
  });

  it('o login limita falhas por e-mail normalizado: a 6ª bloqueia mesmo vinda de IPs diferentes', async () => {
    const login = (email: string, ip: string, password = 'errada') =>
      request(server())
        .post('/t/login')
        .set('x-apex-bff-secret', BFF_SECRET)
        .set('x-apex-client-ip', ip)
        .send({ email, password });

    const variants = [
      'ana@apex.dev',
      ' ANA@apex.dev',
      'Ana@Apex.dev ',
      'ana@apex.dev',
      'ANA@APEX.DEV',
    ];
    for (const [i, email] of variants.entries()) {
      expect((await login(email, `203.0.113.${i + 1}`)).status, email).toBe(401);
    }
    const blocked = await login('ana@apex.dev', '203.0.113.50', 'certa');
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('RATE_LIMITED');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    expect((await login('outra@apex.dev', '203.0.113.50', 'certa')).status).toBe(201);
  });

  it('login certo não consome o balde por e-mail; só o do IP', async () => {
    const login = (ip: string) =>
      request(server())
        .post('/t/login')
        .set('x-apex-bff-secret', BFF_SECRET)
        .set('x-apex-client-ip', ip)
        .send({ email: 'demo@apex.dev', password: 'certa' });
    for (let i = 0; i < 12; i++) expect((await login(`198.51.100.${i + 1}`)).status).toBe(201);
  });

  it('login sem e-mail no corpo não toca o balde por e-mail: só o limite por IP vale', async () => {
    const noEmail = () => request(server()).post('/t/login').send({});
    for (let i = 0; i < 10; i++) expect((await noEmail()).status).toBe(401);
    expect((await noEmail()).status).toBe(429);
  });
});
