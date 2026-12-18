import { Global, Module } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { DomainEvents } from '@/core/events/domain-events';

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
        new DomainEvents({ error: (message, meta) => logger.error({ meta }, message) }),
    },
  ],
  exports: [DomainEvents],
})
export class EventsModule {}
