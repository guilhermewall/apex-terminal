import { saoPauloDayRange } from '@/core/time/sao-paulo-day';
import {
  REMOVED_USER_NAME,
  SlotBoardReader,
  type SlotBoardRawRow,
} from '@/modules/slots/domain/slot/application/repositories/slot-board.reader';
import { compareResources } from '@/modules/slots/domain/slot/enterprise/services/compare-resources';
import type { InMemoryReservationsRepository } from './in-memory-reservations.repository';
import type { InMemoryResourcesRepository } from './in-memory-resources.repository';
import type { InMemorySlotsRepository } from './in-memory-slots.repository';
import { reservationsSnapshot, slotsSnapshot } from './snapshots';

/** Só filtra, ordena e junta dados crus; a precedência de status é do domínio. */
export class InMemorySlotBoardReader extends SlotBoardReader {
  constructor(
    private readonly slots: InMemorySlotsRepository,
    private readonly resources: InMemoryResourcesRepository,
    private readonly reservations: InMemoryReservationsRepository,
    private readonly creatorNames: ReadonlyMap<string, string> = new Map(),
  ) {
    super();
  }

  async board(date: string): Promise<SlotBoardRawRow[]> {
    const { start, end } = saoPauloDayRange(date);
    const [slots, reservations, resources] = await Promise.all([
      slotsSnapshot(this.slots),
      reservationsSnapshot(this.reservations),
      this.resources.list(),
    ]);

    return [...resources].sort(compareResources).map((resource) => ({
      resource,
      slots: slots
        .filter(
          (s) =>
            !s.isRemoved &&
            s.resourceId.equals(resource.id) &&
            s.window.startsAt >= start &&
            s.window.startsAt < end,
        )
        .sort((a, b) => a.window.startsAt.getTime() - b.window.startsAt.getTime())
        .map((slot) => ({
          slot,
          reservations: reservations
            .filter((r) => r.slotId === slot.id.toString())
            .map((r) => ({ id: r.id.toString(), status: r.status, cancelledAt: r.cancelledAt })),
          createdByName: this.creatorNames.get(slot.createdBy) ?? REMOVED_USER_NAME,
        })),
    }));
  }
}
