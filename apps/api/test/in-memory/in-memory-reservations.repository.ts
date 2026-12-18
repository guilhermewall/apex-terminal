import type { DomainEvents } from '@/core/events/domain-events';
import { ReservationsRepository } from '@/modules/reservations/domain/reservation/application/repositories/reservations.repository';
import { SlotAlreadyBookedError } from '@/modules/reservations/domain/reservation/application/use-cases/errors/slot-already-booked.error';
import { occupiesSlot } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation-occupancy';
import { Reservation } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation';

/** Cópia reidratada (sem eventos): o que o repositório guarda e devolve, como um banco isolaria. */
function copyOf(r: Reservation): Reservation {
  return Reservation.restore(
    {
      code: r.code,
      slotId: r.slotId,
      passenger: r.passenger,
      partySize: r.partySize,
      status: r.status,
      notes: r.notes,
      createdBy: r.createdBy,
      confirmedBy: r.confirmedBy,
      checkedInBy: r.checkedInBy,
      completedBy: r.completedBy,
      cancelledBy: r.cancelledBy,
      cancellationReason: r.cancellationReason,
      cancellationCause: r.cancellationCause,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      confirmedAt: r.confirmedAt,
      checkedInAt: r.checkedInAt,
      completedAt: r.completedAt,
      cancelledAt: r.cancelledAt,
    },
    r.id,
  );
}

/**
 * `items` guarda os registros persistidos; find* devolve cópias e create/save guardam cópias,
 * então nada que o use case muta fica visível antes do save.
 */
export class InMemoryReservationsRepository extends ReservationsRepository {
  items: Reservation[] = [];

  constructor(protected readonly domainEvents: DomainEvents) {
    super();
  }

  async findById(id: string): Promise<Reservation | null> {
    const found = this.items.find((r) => r.id.toString() === id);
    return found ? copyOf(found) : null;
  }

  async findPendingBySlot(slotId: string): Promise<Reservation[]> {
    return this.items.filter((r) => r.slotId === slotId && r.status === 'PENDING').map(copyOf);
  }

  async hasOccupying(slotId: string, excludeId?: string): Promise<boolean> {
    return this.items.some(
      (r) => r.slotId === slotId && occupiesSlot(r.status) && r.id.toString() !== excludeId,
    );
  }

  async existsByCode(code: string): Promise<boolean> {
    return this.items.some((r) => r.code.value === code);
  }

  async create(reservation: Reservation): Promise<void> {
    this.assertSlotFree(reservation);
    this.items.push(copyOf(reservation));
    await this.domainEvents.dispatch(reservation, 'pre-commit');
  }

  async save(reservation: Reservation): Promise<void> {
    this.assertSlotFree(reservation);
    const index = this.items.findIndex((r) => r.id.equals(reservation.id));
    if (index >= 0) this.items[index] = copyOf(reservation);
    else this.items.push(copyOf(reservation));
    await this.domainEvents.dispatch(reservation, 'pre-commit');
  }

  /** Emula o índice único parcial da R1: um slot tem no máximo uma reserva ocupando. */
  private assertSlotFree(reservation: Reservation): void {
    if (!occupiesSlot(reservation.status)) return;
    const clash = this.items.some(
      (r) =>
        r.slotId === reservation.slotId && !r.id.equals(reservation.id) && occupiesSlot(r.status),
    );
    if (clash) throw new SlotAlreadyBookedError();
  }
}
