import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '@/app.module';
import { WebCacheRevalidator } from '@/core/events/web-cache-revalidator';
import { configureApp } from '@/infra/http/configure-app';
import { FakeWebCacheRevalidator } from '@test/fakes/fake-web-cache-revalidator';

/**
 * Sobe o AppModule real contra o apex_test (env vem do vitest.config.e2e.ts), com a mesma
 * configuração global do main.ts (`configureApp`). `controllers` registra controllers só de teste.
 * O webhook de revalidação vira um fake que guarda as chamadas: o e2e nunca faz HTTP para o
 * WEB_URL (que no ambiente de teste aponta para o Next local).
 */
export async function createTestApp(
  options: { controllers?: Type<unknown>[] } = {},
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: options.controllers ?? [],
  })
    .overrideProvider(WebCacheRevalidator)
    .useValue(new FakeWebCacheRevalidator())
    .compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}
