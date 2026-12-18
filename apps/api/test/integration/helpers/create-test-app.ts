import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '@/app.module';
import { configureApp } from '@/infra/http/configure-app';

/**
 * Sobe o AppModule real contra o apex_test (env vem do vitest.config.e2e.ts), com a mesma
 * configuração global do main.ts (`configureApp`). `controllers` registra controllers só de teste.
 */
export async function createTestApp(
  options: { controllers?: Type<unknown>[] } = {},
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: options.controllers ?? [],
  }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}
