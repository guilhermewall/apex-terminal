import { type Either, left, right } from '@/core/either';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import type { SlotsRepository } from '@/modules/slots/domain/slot/application/repositories/slots.repository';
import { SlotNotFoundError } from '@/modules/slots/domain/slot/application/use-cases/errors/slot-not-found.error';
import type { Reservation } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation';
import type { ReservationsRepository } from '../repositories/reservations.repository';
import { ReservationNotFoundError } from './errors/reservation-not-found.error';

/** Carrega a reserva e o slot dela: toda transição de ciclo de vida precisa do horário do slot. */
export async function loadReservationContext(
  reservations: ReservationsRepository,
  slots: SlotsRepository,
  reservationId: string,
): Promise<
  Either<ReservationNotFoundError | SlotNotFoundError, { reservation: Reservation; slot: Slot }>
> {
  const reservation = await reservations.findById(reservationId);
  if (!reservation) return left(new ReservationNotFoundError());
  const slot = await slots.findById(reservation.slotId);
  if (!slot) return left(new SlotNotFoundError());
  return right({ reservation, slot });
}
