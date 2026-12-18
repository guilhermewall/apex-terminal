/**
 * Exporta o contrato OpenAPI para apps/api/openapi.json (ordenado, estável para diff).
 *
 * Sobe o app em memória com a mesma `configureApp` do main.ts, mas sem `init` nem `listen`:
 * não abre porta e não conecta no banco (o PrismaService só conecta em `onModuleInit`). O
 * documento não depende de nenhum valor de ambiente, então chaves ausentes recebem
 * placeholders só para o módulo de env validar.
 *
 * Uso: `pnpm --filter @apex/api openapi:export`.
 */
import 'reflect-metadata';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PLACEHOLDERS: Record<string, string> = {
  JWT_SECRET: 'openapi-export-only-jwt-secret-0123456789',
  REVALIDATE_SECRET: 'openapi-export-only-revalidate',
  BFF_SHARED_SECRET: 'openapi-export-only-bff-shared-secret-0123456789',
  LOG_LEVEL: 'silent',
};
for (const [key, value] of Object.entries(PLACEHOLDERS)) process.env[key] ??= value;

async function main(): Promise<void> {
  const [{ NestFactory }, { AppModule }, { configureApp }, { serializeOpenApi }] =
    await Promise.all([
      import('@nestjs/core'),
      import('../src/app.module'),
      import('../src/infra/http/configure-app'),
      import('../src/infra/http/serialize-openapi'),
    ]);

  const app = await NestFactory.create(AppModule, { logger: false });
  const document = configureApp(app);
  const target = join(__dirname, '..', 'openapi.json');
  writeFileSync(target, serializeOpenApi(document));
  await app.close();
  console.log(`OpenAPI exportado para ${target}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
