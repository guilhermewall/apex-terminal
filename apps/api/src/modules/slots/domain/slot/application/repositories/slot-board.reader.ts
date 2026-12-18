import type { SlotBoardStatus } from '@apex/contracts';
import type { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import type { SlotBoardReservation } from '@/modules/slots/domain/slot/enterprise/services/resolve-slot-board-status';

export interface SlotBoardRawRow {
  resource: Resource;
  slots: { slot: Slot; reservations: SlotBoardReservation[] }[];
}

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
 * Painel do dia (admin): só devolve dados crus. A precedência de status é regra de domínio
 * (`resolveSlotBoardStatus`), aplicada pelo use case. O leitor garante filtro e ordem:
 * slots removidos fora, recursos por tipo e nome, slots por `startsAt`.
 */
export abstract class SlotBoardReader {
  abstract board(date: string): Promise<SlotBoardRawRow[]>;
}
