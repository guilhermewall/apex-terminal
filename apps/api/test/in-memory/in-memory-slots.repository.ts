import type { DomainEvents } from '@/core/events/domain-events';
import { SlotsRepository } from '@/modules/slots/domain/slot/application/repositories/slots.repository';
import { SlotOverlapError } from '@/modules/slots/domain/slot/application/use-cases/errors/slot-overlap.error';
import { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import type { TimeWindow } from '@/modules/slots/domain/slot/enterprise/entities/value-objects/time-window';

/** Cópia reidratada (sem eventos): o que o repositório guarda e devolve, como um banco isolaria. */
function copyOf(slot: Slot): Slot {
  return Slot.restore(
    {
      resourceId: slot.resourceId,
      window: slot.window,
      createdBy: slot.createdBy,
      deletedAt: slot.deletedAt ? new Date(slot.deletedAt) : null,
      createdAt: new Date(slot.createdAt),
    },
    slot.id,
  );
}

/**
 * `items` guarda os registros persistidos; find* devolve cópias e create/save guardam cópias,
 * então nada que o use case muta fica visível antes do save.
 */
export class InMemorySlotsRepository extends SlotsRepository {
  items: Slot[] = [];

  constructor(private readonly domainEvents: DomainEvents) {
    super();
  }

  async findById(id: string): Promise<Slot | null> {
    const found = this.items.find((s) => s.id.toString() === id);
    return found ? copyOf(found) : null;
  }

  /** Sem concorrência em memória: a trava é só um contrato do banco, aqui é uma leitura. */
  async findByIdForUpdate(id: string): Promise<Slot | null> {
    return this.findById(id);
  }

  async lockResource(): Promise<void> {
    // Sem concorrência em memória: a trava é só um contrato do banco.
  }

  async findOverlapping(resourceId: string, window: TimeWindow): Promise<Slot | null> {
    const found = this.items.find(
      (s) => !s.isRemoved && s.resourceId.toString() === resourceId && s.window.overlaps(window),
    );
    return found ? copyOf(found) : null;
  }

  async create(slot: Slot): Promise<void> {
    // Defesa em profundidade: o banco recusa (exclusion constraint) o que o use case não pegou.
    const clash = await this.findOverlapping(slot.resourceId.toString(), slot.window);
    if (clash) throw new SlotOverlapError('Este horário sobrepõe outro slot do recurso.');
    this.items.push(copyOf(slot));
    await this.domainEvents.dispatch(slot, 'pre-commit');
  }

  async save(slot: Slot): Promise<void> {
    const index = this.items.findIndex((s) => s.id.equals(slot.id));
    if (index >= 0) this.items[index] = copyOf(slot);
    else this.items.push(copyOf(slot));
    await this.domainEvents.dispatch(slot, 'pre-commit');
  }
}
