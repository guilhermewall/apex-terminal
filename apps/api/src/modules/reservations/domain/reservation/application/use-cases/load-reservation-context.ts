import { type Either, left, right } from '@/core/either';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import type { SlotsRepository } from '@/modules/slots/domain/slot/application/repositories/slots.repository';
import { SlotNotFoundError } from '@/modules/slots/domain/slot/application/use-cases/errors/slot-not-found.error';
import type { Reservation } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation';
import type { ReservationsRepository } from '../repositories/reservations.repository';
import { ReservationNotFoundError } from './errors/reservation-not-found.error';

/**
 * Carrega a reserva e o slot dela: toda transição de ciclo de vida precisa do horário do slot.
 *
 * Ordem: lê a reserva (só para saber o slot), TRAVA o slot e RELÊ a reserva. A primeira leitura
 * pode estar velha (outra transação pode ter confirmado, cancelado ou feito check-in enquanto
 * esperávamos a trava); só a leitura posterior à trava vale, senão o save sobrescreveria o estado
 * confirmado por quem passou na frente. Reservas nunca são travadas: a ordem é sempre slot -> reservas.
 */
export async function loadReservationContext(
  reservations: ReservationsRepository,
  slots: SlotsRepository,
  reservationId: string,
): Promise<
  Either<ReservationNotFoundError | SlotNotFoundError, { reservation: Reservation; slot: Slot }>
> {
  const peeked = await reservations.findById(reservationId);
  if (!peeked) return left(new ReservationNotFoundError());
  const slot = await slots.findByIdForUpdate(peeked.slotId);
  if (!slot) return left(new SlotNotFoundError());
  const reservation = await reservations.findById(reservationId);
  if (!reservation) return left(new ReservationNotFoundError());
  return right({ reservation, slot });
}
