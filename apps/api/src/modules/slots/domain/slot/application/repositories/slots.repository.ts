import type { Slot } from '../../enterprise/entities/slot';
import type { TimeWindow } from '../../enterprise/entities/value-objects/time-window';

export abstract class SlotsRepository {
  abstract findById(id: string): Promise<Slot | null>;
  /** Primeiro slot ativo do recurso que sobrepõe a janela. Ignora removidos. */
  abstract findOverlapping(resourceId: string, window: TimeWindow): Promise<Slot | null>;
  /** Lança SlotOverlapError quando o banco recusa (R10, defesa em profundidade). */
  abstract create(slot: Slot): Promise<void>;
  abstract save(slot: Slot): Promise<void>;
}
