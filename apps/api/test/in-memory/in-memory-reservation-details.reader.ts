import { saoPauloDayRange } from '@/core/time/sao-paulo-day';
import {
  type ListReservationsQuery,
  ReservationDetailsReader,
  type ReservationDetails,
} from '@/modules/reservations/domain/reservation/application/repositories/reservation-details.reader';
import type { InMemoryReservationsRepository } from './in-memory-reservations.repository';
import type { InMemoryResourcesRepository } from './in-memory-resources.repository';
import type { InMemorySlotsRepository } from './in-memory-slots.repository';

export class InMemoryReservationDetailsReader extends ReservationDetailsReader {
  /** `userNames` faz o papel do JOIN com users que o leitor Prisma fará. */
  constructor(
    private readonly reservations: InMemoryReservationsRepository,
    private readonly slots: InMemorySlotsRepository,
    private readonly resources: InMemoryResourcesRepository,
    private readonly userNames: ReadonlyMap<string, string>,
  ) {
    super();
  }

  async findById(id: string): Promise<ReservationDetails | null> {
    const reservation = await this.reservations.findById(id);
    return reservation ? this.join(reservation) : null;
  }

  async list(query: ListReservationsQuery) {
    const range = query.date ? saoPauloDayRange(query.date) : null;
    const all: ReservationDetails[] = [];
    for (const { id } of this.reservations.items) {
      const found = await this.findById(id.toString());
      if (found) all.push(found);
    }

    const matches = all
      .filter((d) => !query.status || d.reservation.status === query.status)
      .filter((d) => !query.slotId || d.slot.id.toString() === query.slotId)
      .filter(
        (d) =>
          !range || (d.slot.window.startsAt >= range.start && d.slot.window.startsAt < range.end),
      )
      .sort(
        (a, b) =>
          a.slot.window.startsAt.getTime() - b.slot.window.startsAt.getTime() ||
          a.reservation.createdAt.getTime() - b.reservation.createdAt.getTime(),
      );

    const offset = (query.page - 1) * query.pageSize;
    return { items: matches.slice(offset, offset + query.pageSize), total: matches.length };
  }

  private async join(
    reservation: NonNullable<Awaited<ReturnType<InMemoryReservationsRepository['findById']>>>,
  ): Promise<ReservationDetails | null> {
    const slot = await this.slots.findById(reservation.slotId);
    if (!slot) return null;
    const resource = await this.resources.findById(slot.resourceId.toString());
    if (!resource) return null;
    const name = this.userNames.get(reservation.createdBy);
    if (name === undefined) {
      throw new Error(`Fixture sem usuário cadastrado: ${reservation.createdBy}`);
    }
    return { reservation, slot, resource, createdBy: { id: reservation.createdBy, name } };
  }
}
