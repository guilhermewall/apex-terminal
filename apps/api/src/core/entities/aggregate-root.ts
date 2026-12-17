import type { DomainEvent } from '../events/domain-event';
import { Entity } from './entity';

export abstract class AggregateRoot<P> extends Entity<P> {
  private _domainEvents: DomainEvent[] = [];

  /** Cópia somente leitura: eventos só mudam via addDomainEvent/clearEvents. */
  get domainEvents(): readonly DomainEvent[] {
    return [...this._domainEvents];
  }

  protected addDomainEvent(event: DomainEvent): void {
    this._domainEvents.push(event);
  }

  clearEvents(): void {
    this._domainEvents = [];
  }
}
