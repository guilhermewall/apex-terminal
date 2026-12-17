import type { SlotBoardStatus } from '@apex/contracts';
import { saoPauloDayRange } from '@/core/time/sao-paulo-day';
import {
  SlotBoardReader,
  type SlotBoardEntry,
  type SlotBoardRow,
} from '@/modules/slots/domain/slot/application/repositories/slot-board.reader';
import type { InMemoryReservationsRepository } from './in-memory-reservations.repository';
import type { InMemoryResourcesRepository } from './in-memory-resources.repository';
import type { InMemorySlotsRepository } from './in-memory-slots.repository';
import { OCCUPYING_STATUSES, reservationsSnapshot, slotsSnapshot } from './snapshots';

export class InMemorySlotBoardReader extends SlotBoardReader {
  constructor(
    private readonly slots: InMemorySlotsRepository,
    private readonly resources: InMemoryResourcesRepository,
    private readonly reservations: InMemoryReservationsRepository,
  ) {
    super();
  }

  async board(date: string): Promise<SlotBoardRow[]> {
    const { start, end } = saoPauloDayRange(date);
    const [slots, reservations, resources] = await Promise.all([
      slotsSnapshot(this.slots),
      reservationsSnapshot(this.reservations),
      this.resources.list(),
    ]);

    const rows: SlotBoardRow[] = [...resources]
      .sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name, 'pt-BR'))
      .map((resource) => {
        const entries: SlotBoardEntry[] = slots
          .filter(
            (s) =>
              !s.isRemoved &&
              s.resourceId.equals(resource.id) &&
              s.window.startsAt >= start &&
              s.window.startsAt < end,
          )
          .sort((a, b) => a.window.startsAt.getTime() - b.window.startsAt.getTime())
          .map((slot) => {
            const mine = reservations.filter((r) => r.slotId === slot.id.toString());
            const occupant = mine.find((r) =>
              (OCCUPYING_STATUSES as readonly string[]).includes(r.status),
            );
            const pendingCount = mine.filter((r) => r.status === 'PENDING').length;
            let status: SlotBoardStatus = 'FREE';
            if (occupant) status = occupant.status as SlotBoardStatus;
            else if (pendingCount > 0) status = 'PENDING';
            else if (mine.length > 0) status = 'CANCELLED';
            return {
              slot,
              status,
              pendingCount,
              reservationId: occupant ? occupant.id.toString() : null,
            };
          });
        return { resource, slots: entries };
      });
    return rows;
  }
}
