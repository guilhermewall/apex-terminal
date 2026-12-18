import type { AggregateRoot } from '../entities/aggregate-root';
import type { DomainEvent } from './domain-event';

export type EventPhase = 'pre-commit' | 'post-commit';

export interface DomainEventHandler<E extends DomainEvent = DomainEvent> {
  handle(event: E): Promise<void>;
}

/** Porta mínima de log, para o core não depender de pino. */
export interface DomainEventsLogger {
  error(message: string, meta?: unknown): void;
}

interface Registration {
  eventName: string;
  handler: DomainEventHandler;
  phase: EventPhase;
}

/**
 * Despacho em duas fases. pre-commit roda dentro da transação e propaga erros (aborta);
 * post-commit roda depois do commit, erros são logados e engolidos.
 */
export class DomainEvents {
  private readonly registrations: Registration[] = [];

  constructor(private readonly logger: DomainEventsLogger = { error: () => undefined }) {}

  register(eventName: string, handler: DomainEventHandler, phase: EventPhase): void {
    this.registrations.push({ eventName, handler, phase });
  }

  async dispatch(aggregate: AggregateRoot<unknown>, phase: EventPhase): Promise<void> {
    for (const event of [...aggregate.domainEvents]) {
      const handlers = this.registrations.filter(
        (r) => r.eventName === event.name && r.phase === phase,
      );
      for (const { handler } of handlers) {
        if (phase === 'pre-commit') {
          await handler.handle(event);
          continue;
        }
        try {
          await handler.handle(event);
        } catch (error) {
          this.logger.error('Falha em handler de evento pós-commit', {
            event: event.name,
            handler: handler.constructor.name,
            aggregateId: event.aggregateId().toString(),
            error,
          });
        }
      }
    }
    if (phase === 'post-commit') aggregate.clearEvents();
  }
}
