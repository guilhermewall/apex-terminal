import 'reflect-metadata';
import { loadDotenvFile, loadEnv } from './infra/env/load-env';

async function bootstrap() {
  // Valida o ambiente antes de importar o Nest: env inválido sai com a mensagem formatada.
  loadDotenvFile();
  const env = loadEnv(process.env);

  const [{ NestFactory }, { default: helmet }, { Logger }, { AppModule }] = await Promise.all([
    import('@nestjs/core'),
    import('helmet'),
    import('nestjs-pino'),
    import('./app.module'),
  ]);

  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  app.use(helmet());
  app.enableCors({ origin: env.CORS_ORIGIN, credentials: true });
  await app.listen(env.PORT);
}

void bootstrap();
