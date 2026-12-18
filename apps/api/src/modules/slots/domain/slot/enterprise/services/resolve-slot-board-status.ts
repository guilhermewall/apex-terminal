import { occupiesSlot, type ReservationStatus, type SlotBoardStatus } from '@apex/contracts';

export interface SlotBoardReservation {
  id: string;
  status: ReservationStatus;
  /** Só nas canceladas; escolhe a cancelada mais recente do slot. */
  cancelledAt: Date | null;
}

export interface ResolvedSlotBoardStatus {
  status: SlotBoardStatus;
  pendingCount: number;
  reservationId: string | null;
}

/**
 * Precedência do painel: ocupante (com seu reservationId) > PENDING (pendingCount > 0, sem
 * reservationId) > CANCELLED (só canceladas, com o id da cancelada mais recente) > FREE.
 * Os leitores só devolvem dados; a regra mora aqui.
 *
 * "Mais recente" (Ruling R12, o painel mostra o resumo da reserva cancelada como o protótipo):
 * o maior `cancelledAt`; sem `cancelledAt` conta como o mais antigo. Empate (ou nenhum com data):
 * a última da lista, que os leitores entregam por `createdAt` e `id` crescentes, ou seja, a criada
 * por último.
 */
export function resolveSlotBoardStatus(
  reservations: readonly SlotBoardReservation[],
): ResolvedSlotBoardStatus {
  const pendingCount = reservations.filter((r) => r.status === 'PENDING').length;
  const occupant = reservations.find((r) => occupiesSlot(r.status));

  if (occupant) return { status: occupant.status, pendingCount, reservationId: occupant.id };
  if (pendingCount > 0) return { status: 'PENDING', pendingCount, reservationId: null };
  if (reservations.length > 0) {
    return {
      status: 'CANCELLED',
      pendingCount: 0,
      reservationId: latestCancelled(reservations).id,
    };
  }
  return { status: 'FREE', pendingCount: 0, reservationId: null };
}

const cancelledTime = (r: SlotBoardReservation) => r.cancelledAt?.getTime() ?? -Infinity;

/** A cancelada mais recente de uma lista não vazia (ver a regra acima). */
function latestCancelled(reservations: readonly SlotBoardReservation[]): SlotBoardReservation {
  return reservations.reduce((latest, r) =>
    cancelledTime(r) >= cancelledTime(latest) ? r : latest,
  );
}
