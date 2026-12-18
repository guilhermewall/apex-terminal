import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ErrorCode } from '@apex/contracts';
import { type INestApplication, RequestMethod } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ModulesContainer, Reflector } from '@nestjs/core';
import type { OpenAPIObject } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '@/app.module';
import { AuthThrottlerGuard } from '@/infra/http/auth-throttler.guard';
import { IS_PUBLIC_KEY } from '@/infra/http/auth/public.decorator';
import { ROLES_KEY } from '@/infra/http/auth/roles.decorator';
import { configureApp } from '@/infra/http/configure-app';
import { errorStatusMap } from '@/infra/http/error-status.map';
import { serializeOpenApi } from '@/infra/http/serialize-openapi';

interface RouteMeta {
  method: string;
  path: string;
  isPublic: boolean;
  hasRoles: boolean;
  rateLimited: boolean;
}

/**
 * Rotas do app lidas dos metadados do Nest (controllers registrados, @Public, @Roles e o guard
 * de rate limit), para os testes não dependerem de listas escritas à mão.
 */
function routesFromMetadata(app: INestApplication): RouteMeta[] {
  const reflector = app.get(Reflector);
  const routes: RouteMeta[] = [];
  for (const module of app.get(ModulesContainer).values()) {
    for (const wrapper of module.controllers.values()) {
      const controller = wrapper.metatype as (new (...args: never[]) => object) | null;
      if (!controller) continue;
      const base = (Reflect.getMetadata(PATH_METADATA, controller) as string | undefined) ?? '';
      for (const name of Object.getOwnPropertyNames(controller.prototype)) {
        const handler = controller.prototype[name] as unknown;
        if (name === 'constructor' || typeof handler !== 'function') continue;
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
        const sub = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
        if (method === undefined || sub === undefined) continue;
        const targets = [handler, controller];
        const guards = [
          ...((Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[] | undefined) ?? []),
          ...((Reflect.getMetadata(GUARDS_METADATA, controller) as unknown[] | undefined) ?? []),
        ];
        const path = `/${[base, sub].filter((p) => p && p !== '/').join('/')}`.replace(
          /:(\w+)/g,
          '{$1}',
        );
        routes.push({
          method: RequestMethod[method].toLowerCase(),
          path,
          isPublic: reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets) === true,
          hasRoles: (reflector.getAllAndOverride<unknown[]>(ROLES_KEY, targets) ?? []).length > 0,
          rateLimited: guards.includes(AuthThrottlerGuard),
        });
      }
    }
  }
  return routes;
}

type Operation = {
  security?: unknown[];
  responses: Record<string, { description?: string; content?: unknown }>;
};

/**
 * Sobe o app sem `init`: não abre porta nem conecta no banco. Garante que o openapi.json
 * versionado reflete as rotas atuais e que os erros de cada rota estão documentados.
 */
describe('documento OpenAPI', () => {
  let app: INestApplication;
  let document: OpenAPIObject;
  let routes: RouteMeta[];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    document = configureApp(app);
    routes = routesFromMetadata(app);
  });

  afterAll(async () => {
    await app.close();
  });

  const operation = (method: string, path: string) =>
    document.paths[path]?.[method as 'get'] as unknown as Operation;

  const operations = () =>
    Object.entries(document.paths).flatMap(([path, item]) =>
      Object.entries(item).map(([method, op]) => ({
        route: `${method.toUpperCase()} ${path}`,
        op: op as Operation,
      })),
    );

  /** Códigos citados na descrição de uma resposta (formato "- `CODE`: ..."). */
  const codesIn = (description = '') =>
    [...description.matchAll(/`([A-Z_]+)`:/g)].map((m) => m[1]!);

  const codesAt = (method: string, path: string, status: number) =>
    codesIn(operation(method, path).responses[String(status)]?.description);

  it('está em dia com os controllers (rode `pnpm --filter @apex/api openapi:export` se falhar)', () => {
    const committed = readFileSync(join(__dirname, '../../openapi.json'), 'utf8');
    expect(serializeOpenApi(document)).toBe(committed);
  });

  it('POST /reservations documenta 409 (SLOT_NOT_AVAILABLE, CONCURRENT_OPERATION) e 422 de idempotência', () => {
    expect(codesAt('post', '/reservations', 409)).toEqual(
      expect.arrayContaining(['SLOT_NOT_AVAILABLE', 'CONCURRENT_OPERATION']),
    );
    expect(codesAt('post', '/reservations', 422)).toEqual(
      expect.arrayContaining(['IDEMPOTENCY_KEY_REUSED', 'VALIDATION_ERROR']),
    );
    expect(codesAt('post', '/reservations', 403)).toEqual(['FORBIDDEN_ACTION']);
  });

  it('confirmar documenta 409 SLOT_ALREADY_BOOKED (R1)', () => {
    expect(codesAt('patch', '/reservations/{id}/confirm', 409)).toContain('SLOT_ALREADY_BOOKED');
  });

  it('as rotas dos metadados são as do documento', () => {
    const documented = operations()
      .map(({ route }) => route)
      .sort();
    expect(routes.map((r) => `${r.method.toUpperCase()} ${r.path}`).sort()).toEqual(documented);
  });

  it('toda rota com o guard de rate limit documenta 429 RATE_LIMITED', () => {
    const limited = routes.filter((r) => r.rateLimited);
    expect(limited.map((r) => r.path).sort()).toEqual([
      '/auth/login',
      '/auth/logout',
      '/auth/refresh',
    ]);
    for (const { method, path } of limited) {
      expect(codesAt(method, path, 429), `${method} ${path}`).toEqual(['RATE_LIMITED']);
    }
    expect(codesAt('post', '/auth/login', 401)).toEqual(['INVALID_CREDENTIALS']);
  });

  it('toda rota sem @Public documenta 401 UNAUTHENTICATED e TOKEN_EXPIRED', () => {
    const protectedRoutes = routes.filter((r) => !r.isPublic);
    expect(protectedRoutes.length).toBeGreaterThanOrEqual(10);
    for (const { method, path } of protectedRoutes) {
      expect(codesAt(method, path, 401), `${method} ${path}`).toEqual(
        expect.arrayContaining(['UNAUTHENTICATED', 'TOKEN_EXPIRED']),
      );
    }
  });

  it('toda rota com @Roles documenta 403 FORBIDDEN_ACTION, e só elas', () => {
    expect(routes.filter((r) => r.hasRoles).length).toBeGreaterThanOrEqual(8);
    for (const { method, path, hasRoles } of routes) {
      expect(codesAt(method, path, 403), `${method} ${path}`).toEqual(
        hasRoles ? ['FORBIDDEN_ACTION'] : [],
      );
    }
  });

  it('todo código documentado existe no catálogo e está no status do mapa', () => {
    const catalog = new Set<string>(Object.values(ErrorCode));
    let documented = 0;
    for (const { route, op } of operations()) {
      for (const [status, response] of Object.entries(op.responses)) {
        if (Number(status) < 400) continue;
        const codes = codesIn(response.description);
        expect(codes.length, `${route} ${status} sem códigos`).toBeGreaterThan(0);
        expect(response.content, `${route} ${status} sem o envelope`).toEqual({
          'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
        });
        for (const code of codes) {
          expect(catalog.has(code), `${route}: ${code} fora do catálogo`).toBe(true);
          // 400 é o JSON malformado do body-parser (VALIDATION_ERROR fora do mapa).
          const expected = status === '400' ? 400 : errorStatusMap[code as ErrorCode];
          expect(Number(status), `${route}: ${code}`).toBe(expected);
          documented += 1;
        }
      }
    }
    expect(documented).toBeGreaterThan(40);
  });

  it('nenhum schema usa `type` em lista nem `type: null` (inválidos no OpenAPI 3.0; nulo é `nullable`)', () => {
    const offenders: string[] = [];
    const walk = (node: unknown, path: string) => {
      if (Array.isArray(node)) return node.forEach((item, i) => walk(item, `${path}[${i}]`));
      if (typeof node !== 'object' || node === null) return;
      for (const [key, value] of Object.entries(node)) {
        if (key === 'type' && (Array.isArray(value) || value === 'null')) offenders.push(path);
        walk(value, `${path}.${key}`);
      }
    };
    walk(document, '$');
    expect(document.openapi).toMatch(/^3\.0\./);
    expect(offenders, `${offenders.length} schemas com type inválido no 3.0`).toEqual([]);
  });

  it('o envelope de erro documentado é o do filtro global', () => {
    const schema = document.components?.schemas?.ErrorResponse as {
      required?: string[];
      properties?: Record<string, unknown>;
    };
    expect(schema.required).toEqual(['statusCode', 'code', 'message']);
    expect(Object.keys(schema.properties ?? {})).toEqual([
      'statusCode',
      'code',
      'message',
      'fields',
    ]);
  });
});
