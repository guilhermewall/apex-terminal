import type { DomainEvents } from '../../src/core/events/domain-events';
import { SlotsRepository } from '../../src/modules/slots/domain/slot/application/repositories/slots.repository';
import { SlotOverlapError } from '../../src/modules/slots/domain/slot/application/use-cases/errors/slot-overlap.error';
import type { Slot } from '../../src/modules/slots/domain/slot/enterprise/entities/slot';
import type { TimeWindow } from '../../src/modules/slots/domain/slot/enterprise/entities/value-objects/time-window';

export class InMemorySlotsRepository extends SlotsRepository {
  items: Slot[] = [];

  constructor(private readonly domainEvents: DomainEvents) {
    super();
  }

  async findById(id: string): Promise<Slot | null> {
    return this.items.find((s) => s.id.toString() === id) ?? null;
  }

  async findOverlapping(resourceId: string, window: TimeWindow): Promise<Slot | null> {
    return (
      this.items.find(
        (s) => !s.isRemoved && s.resourceId.toString() === resourceId && s.window.overlaps(window),
      ) ?? null
    );
  }

  async create(slot: Slot): Promise<void> {
    // Defesa em profundidade: o banco recusa (exclusion constraint) o que o use case não pegou.
    const clash = await this.findOverlapping(slot.resourceId.toString(), slot.window);
    if (clash) throw new SlotOverlapError('Este horário sobrepõe outro slot do recurso.');
    this.items.push(slot);
    await this.domainEvents.dispatch(slot, 'pre-commit');
  }

  async save(slot: Slot): Promise<void> {
    const index = this.items.findIndex((s) => s.id.equals(slot.id));
    if (index >= 0) this.items[index] = slot;
    else this.items.push(slot);
    await this.domainEvents.dispatch(slot, 'pre-commit');
  }
}
