import { Global, Module } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { BackgroundJobs } from '@/core/events/background-jobs';
import { DomainEvents } from '@/core/events/domain-events';
import { DetachedBackgroundJobs } from './detached-background-jobs';
import { logPostCommitFailure } from './post-commit-failure-log';

/**
 * Uma única instância de DomainEvents para a aplicação: repositórios (despacho) e os módulos que
 * registram handlers (histórico, e-mail, SSE) precisam enxergar o mesmo registro. Também é global
 * a porta `BackgroundJobs`, onde os handlers pós-commit entregam o I/O de rede.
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
  ],
  exports: [DomainEvents, BackgroundJobs],
})
export class EventsModule {}
