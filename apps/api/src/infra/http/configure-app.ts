import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import type { Express } from 'express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { z } from 'zod';
import { EnvService } from '@/infra/env/env.service';
import { addErrorResponseSchema } from './api-zod.decorators';

/**
 * Configuração global compartilhada por main.ts e pelos testes e2e (createTestApp), para o
 * pipeline HTTP testado ser o de produção. Guards e filtro globais entram pelo HttpModule
 * (APP_GUARD/APP_FILTER); aqui ficam logger, helmet, CORS e Swagger.
 */
export function configureApp(app: INestApplication): OpenAPIObject {
  // Mensagens do Zod sem texto próprio saem em português, nunca no inglês padrão.
  z.config(z.locales.pt());

  const env = app.get(EnvService);
  app.useLogger(app.get(Logger));

  // Atrás do proxy do Render, req.ip precisa ser o do cliente, ou o rate limit é de todos juntos.
  if (env.get('NODE_ENV') === 'production') {
    (app.getHttpAdapter().getInstance() as Express).set('trust proxy', 1);
  }

  app.use(helmet());
  // Sem `credentials`: o front chama a API pelo BFF com Bearer; a API nunca lê cookies.
  app.enableCors({ origin: env.get('CORS_ORIGIN') });

  const config = new DocumentBuilder()
    .setTitle('Apex Terminal API')
    .setDescription('Reservas do terminal de aviação executiva.')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  addErrorResponseSchema(document);
  SwaggerModule.setup('docs', app, document, { jsonDocumentUrl: 'docs-json' });
  // O script `openapi:export` grava este mesmo documento em apps/api/openapi.json.
  return document;
}
