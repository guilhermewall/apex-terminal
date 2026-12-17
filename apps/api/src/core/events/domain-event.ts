import type { UniqueEntityId } from '../entities/unique-entity-id';

export interface DomainEvent {
  readonly name: string;
  readonly occurredAt: Date;
  aggregateId(): UniqueEntityId;
}
