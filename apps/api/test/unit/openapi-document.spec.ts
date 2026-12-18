import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { AppModule } from '@/app.module';
import { configureApp } from '@/infra/http/configure-app';
import { serializeOpenApi } from '@/infra/http/serialize-openapi';

/**
 * Garante que o apps/api/openapi.json versionado reflete as rotas atuais (a checagem de
 * documentação desatualizada). Sobe o app sem `init`: não abre porta nem conecta no banco.
 */
describe('openapi.json versionado', () => {
  it('está em dia com os controllers (rode `pnpm --filter @apex/api openapi:export` se falhar)', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    const document = configureApp(app);

    const committed = readFileSync(join(__dirname, '../../openapi.json'), 'utf8');
    expect(serializeOpenApi(document)).toBe(committed);

    await app.close();
  });
});
