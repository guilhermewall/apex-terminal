import type { DomainEvents } from '@/core/events/domain-events';
import { ReservationsRepository } from '@/modules/reservations/domain/reservation/application/repositories/reservations.repository';
import { SlotAlreadyBookedError } from '@/modules/reservations/domain/reservation/application/use-cases/errors/slot-already-booked.error';
import type { Reservation } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation';

const OCCUPYING = ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'];

export class InMemoryReservationsRepository extends ReservationsRepository {
  items: Reservation[] = [];

  constructor(protected readonly domainEvents: DomainEvents) {
    super();
  }

  async findById(id: string): Promise<Reservation | null> {
    return this.items.find((r) => r.id.toString() === id) ?? null;
  }

  async findPendingBySlot(slotId: string): Promise<Reservation[]> {
    return this.items.filter((r) => r.slotId === slotId && r.status === 'PENDING');
  }

  async hasOccupying(slotId: string, excludeId?: string): Promise<boolean> {
    return this.items.some(
      (r) => r.slotId === slotId && OCCUPYING.includes(r.status) && r.id.toString() !== excludeId,
    );
  }

  async existsByCode(code: string): Promise<boolean> {
    return this.items.some((r) => r.code.value === code);
  }

  async create(reservation: Reservation): Promise<void> {
    this.assertSlotFree(reservation);
    this.items.push(reservation);
    await this.domainEvents.dispatch(reservation, 'pre-commit');
  }

  async save(reservation: Reservation): Promise<void> {
    this.assertSlotFree(reservation);
    const index = this.items.findIndex((r) => r.id.equals(reservation.id));
    if (index >= 0) this.items[index] = reservation;
    else this.items.push(reservation);
    await this.domainEvents.dispatch(reservation, 'pre-commit');
  }

  /** Emula o índice único parcial da R1: um slot tem no máximo uma reserva ocupando. */
  private assertSlotFree(reservation: Reservation): void {
    if (!OCCUPYING.includes(reservation.status)) return;
    const clash = this.items.some(
      (r) =>
        r.slotId === reservation.slotId &&
        !r.id.equals(reservation.id) &&
        OCCUPYING.includes(r.status),
    );
    if (clash) throw new SlotAlreadyBookedError();
  }
}
