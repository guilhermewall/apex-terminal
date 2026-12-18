import { Global, Module } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { BackgroundJobs } from '@/core/events/background-jobs';
import { DomainEvents } from '@/core/events/domain-events';
import { WebCacheRevalidator } from '@/core/events/web-cache-revalidator';
import { EnvService } from '../env/env.service';
import { DetachedBackgroundJobs } from './detached-background-jobs';
import { HttpWebCacheRevalidator } from './http-web-cache-revalidator';
import { logPostCommitFailure } from './post-commit-failure-log';

/**
 * Uma única instância de DomainEvents para a aplicação: repositórios (despacho) e os módulos que
 * registram handlers (histórico, e-mail, SSE) precisam enxergar o mesmo registro. Também são
 * globais as portas que os handlers pós-commit de reservas e de slots usam: `BackgroundJobs`, onde
 * entregam o I/O de rede, e `WebCacheRevalidator` (o webhook de revalidação do web). Nos testes,
 * o `createTestApp` troca o revalidador por um fake: o e2e nunca chama o WEB_URL de verdade.
 */
@Global()
@Module({
  providers: [
    {
      provide: DomainEvents,
      inject: [PinoLogger],
      useFactory: (logger: PinoLogger) =>
        new DomainEvents({ error: (message, meta) => logPostCommitFailure(logger, message, meta) }),
    },
    {
      provide: DetachedBackgroundJobs,
      inject: [PinoLogger],
      useFactory: (logger: PinoLogger) => {
        logger.setContext(DetachedBackgroundJobs.name);
        return new DetachedBackgroundJobs({ error: (obj, message) => logger.error(obj, message) });
      },
    },
    { provide: BackgroundJobs, useExisting: DetachedBackgroundJobs },
    {
      provide: WebCacheRevalidator,
      inject: [EnvService],
      useFactory: (env: EnvService) =>
        new HttpWebCacheRevalidator({
          webUrl: env.get('WEB_URL'),
          secret: env.get('REVALIDATE_SECRET'),
        }),
    },
  ],
  exports: [DomainEvents, BackgroundJobs, WebCacheRevalidator],
})
export class EventsModule {}
