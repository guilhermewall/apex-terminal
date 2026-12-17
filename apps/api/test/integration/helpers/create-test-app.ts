import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '@/app.module';

/**
 * Sobe o AppModule real contra o apex_test (env vem do vitest.config.e2e.ts).
 *
 * Ponto de extensão (Tarefa 12): registrar aqui os mesmos pipes, filtros e guards globais
 * que o main.ts usa, para que os testes e2e exercitem o mesmo pipeline HTTP. Hoje não existe
 * nenhum, então nada é registrado.
 */
export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
}
