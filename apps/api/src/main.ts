import 'reflect-metadata';
import { loadDotenvFile, loadEnv } from './infra/env/load-env';

async function bootstrap() {
  // Valida o ambiente antes de importar o Nest: env inválido sai com a mensagem formatada.
  loadDotenvFile();
  const env = loadEnv(process.env);

  const [{ NestFactory }, { configureApp }, { AppModule }] = await Promise.all([
    import('@nestjs/core'),
    import('./infra/http/configure-app'),
    import('./app.module'),
  ]);

  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  configureApp(app);
  // SIGTERM/SIGINT disparam onModuleDestroy (esvazia o BackgroundJobs) e beforeApplicationShutdown (fecha os streams SSE).
  app.enableShutdownHooks();
  await app.listen(env.PORT);
}

void bootstrap();
