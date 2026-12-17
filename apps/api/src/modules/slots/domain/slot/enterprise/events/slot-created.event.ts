import type { DomainEvent } from '../../../../../../core/events/domain-event';
import type { UniqueEntityId } from '../../../../../../core/entities/unique-entity-id';
import type { Slot } from '../entities/slot';

export class SlotCreated implements DomainEvent {
  readonly name = 'slot.created';

  constructor(
    readonly slot: Slot,
    readonly occurredAt: Date,
  ) {}

  get slotId(): string {
    return this.slot.id.toString();
  }

  get resourceId(): string {
    return this.slot.resourceId.toString();
  }

  aggregateId(): UniqueEntityId {
    return this.slot.id;
  }
}
