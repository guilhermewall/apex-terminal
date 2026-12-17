import { AggregateRoot } from '../../../../../../core/entities/aggregate-root';
import type { UniqueEntityId } from '../../../../../../core/entities/unique-entity-id';
import { SlotCreated } from '../events/slot-created.event';
import { SlotRemoved } from '../events/slot-removed.event';
import type { TimeWindow } from './value-objects/time-window';

export interface SlotProps {
  resourceId: UniqueEntityId;
  window: TimeWindow;
  createdBy: string;
  deletedAt: Date | null;
  createdAt: Date;
}

export class Slot extends AggregateRoot<SlotProps> {
  static create(
    input: { resourceId: UniqueEntityId; window: TimeWindow; createdBy: string },
    now: Date,
  ): Slot {
    const slot = new Slot({ ...input, deletedAt: null, createdAt: now });
    slot.addDomainEvent(new SlotCreated(slot, now));
    return slot;
  }

  /** Reidratação a partir da persistência: não registra eventos. */
  static restore(props: SlotProps, id?: UniqueEntityId): Slot {
    return new Slot(props, id);
  }

  remove(now: Date): void {
    if (this.isRemoved) return;
    this.props.deletedAt = now;
    this.addDomainEvent(new SlotRemoved(this, now));
  }

  hasStarted(now: Date): boolean {
    return this.props.window.startsAt.getTime() <= now.getTime();
  }

  get resourceId(): UniqueEntityId {
    return this.props.resourceId;
  }
  get window(): TimeWindow {
    return this.props.window;
  }
  get createdBy(): string {
    return this.props.createdBy;
  }
  get deletedAt(): Date | null {
    return this.props.deletedAt;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get isRemoved(): boolean {
    return this.props.deletedAt !== null;
  }
}
