import type { Reservation } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation';

export abstract class ReservationsRepository {
  abstract findById(id: string): Promise<Reservation | null>;
  abstract findPendingBySlot(slotId: string): Promise<Reservation[]>;
  /** Ocupar = CONFIRMED, CHECKED_IN ou COMPLETED (R1). `excludeId` ignora a própria reserva. */
  abstract hasOccupying(slotId: string, excludeId?: string): Promise<boolean>;
  abstract existsByCode(code: string): Promise<boolean>;
  /** O repositório despacha os eventos 'pre-commit' (R10), o use case não. */
  abstract create(reservation: Reservation): Promise<void>;
  /** Lança SlotAlreadyBookedError quando o índice único parcial da R1 recusa (corrida). */
  abstract save(reservation: Reservation): Promise<void>;
}
