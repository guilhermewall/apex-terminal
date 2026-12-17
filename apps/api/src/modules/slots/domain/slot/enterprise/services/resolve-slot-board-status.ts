import type { ReservationStatus, SlotBoardStatus } from '@apex/contracts';
import { occupiesSlot } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation-occupancy';

export interface SlotBoardReservation {
  id: string;
  status: ReservationStatus;
}

export interface ResolvedSlotBoardStatus {
  status: SlotBoardStatus;
  pendingCount: number;
  reservationId: string | null;
}

/**
 * Precedência do painel: ocupante (com seu reservationId) > PENDING (pendingCount > 0)
 * > CANCELLED (só canceladas) > FREE. Os leitores só devolvem dados; a regra mora aqui.
 */
export function resolveSlotBoardStatus(
  reservations: readonly SlotBoardReservation[],
): ResolvedSlotBoardStatus {
  const pendingCount = reservations.filter((r) => r.status === 'PENDING').length;
  const occupant = reservations.find((r) => occupiesSlot(r.status));

  if (occupant) return { status: occupant.status, pendingCount, reservationId: occupant.id };
  if (pendingCount > 0) return { status: 'PENDING', pendingCount, reservationId: null };
  if (reservations.length > 0) return { status: 'CANCELLED', pendingCount: 0, reservationId: null };
  return { status: 'FREE', pendingCount: 0, reservationId: null };
}
