import { Global, Module } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { DomainEvents } from '@/core/events/domain-events';
import { logPostCommitFailure } from './post-commit-failure-log';

/**
 * Uma única instância de DomainEvents para a aplicação: repositórios (despacho) e os módulos que
 * registram handlers (histórico, e-mail, SSE) precisam enxergar o mesmo registro.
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
  ],
  exports: [DomainEvents],
})
export class EventsModule {}
