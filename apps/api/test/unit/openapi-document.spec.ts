import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ErrorCode } from '@apex/contracts';
import type { INestApplication } from '@nestjs/common';
import type { OpenAPIObject } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '@/app.module';
import { configureApp } from '@/infra/http/configure-app';
import { errorStatusMap } from '@/infra/http/error-status.map';
import { serializeOpenApi } from '@/infra/http/serialize-openapi';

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

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    document = configureApp(app);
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

  it('rotas de auth com rate limit documentam 429 RATE_LIMITED', () => {
    for (const path of ['/auth/login', '/auth/refresh', '/auth/logout']) {
      expect(codesAt('post', path, 429)).toEqual(['RATE_LIMITED']);
    }
    expect(codesAt('post', '/auth/login', 401)).toEqual(['INVALID_CREDENTIALS']);
  });

  it('toda rota protegida documenta 401 UNAUTHENTICATED e TOKEN_EXPIRED', () => {
    const protectedOps = operations().filter(({ op }) => (op.security ?? []).length > 0);
    expect(protectedOps.length).toBeGreaterThanOrEqual(10);
    for (const { route, op } of protectedOps) {
      expect(codesIn(op.responses['401']?.description), route).toEqual(
        expect.arrayContaining(['UNAUTHENTICATED', 'TOKEN_EXPIRED']),
      );
    }
  });

  it('rotas só de ADMIN ou staff documentam 403 FORBIDDEN_ACTION', () => {
    const roleGuarded: [string, string][] = [
      ['post', '/slots'],
      ['delete', '/slots/{id}'],
      ['get', '/slots/board'],
      ['post', '/reservations'],
      ['delete', '/reservations/{id}'],
      ['patch', '/reservations/{id}/confirm'],
      ['patch', '/reservations/{id}/checkin'],
      ['patch', '/reservations/{id}/complete'],
    ];
    for (const [method, path] of roleGuarded) {
      expect(codesAt(method, path, 403), `${method} ${path}`).toEqual(['FORBIDDEN_ACTION']);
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
