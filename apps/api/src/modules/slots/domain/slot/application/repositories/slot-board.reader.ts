import type { SlotBoardStatus } from '@apex/contracts';
import type { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';

export interface SlotBoardEntry {
  slot: Slot;
  status: SlotBoardStatus;
  pendingCount: number;
  /** Id do ocupante (CONFIRMED, CHECKED_IN, COMPLETED); null nos demais estados. */
  reservationId: string | null;
}

export interface SlotBoardRow {
  resource: Resource;
  slots: SlotBoardEntry[];
}

/**
 * Painel do dia (admin). Precedência do status: ocupante, depois PENDING (pendingCount > 0),
 * depois CANCELLED (só canceladas), senão FREE. Slots removidos ficam de fora.
 * Recursos ordenados por tipo e nome, slots por `startsAt`.
 */
export abstract class SlotBoardReader {
  abstract board(date: string): Promise<SlotBoardRow[]>;
}
