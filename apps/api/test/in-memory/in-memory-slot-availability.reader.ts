import { occupiesSlot } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation-occupancy';
import { saoPauloDayRange } from '@/core/time/sao-paulo-day';
import {
  type FreeSlotsQuery,
  SlotAvailabilityReader,
} from '@/modules/slots/domain/slot/application/repositories/slot-availability.reader';
import { compareNamesPtBr } from '@/modules/slots/domain/slot/enterprise/services/compare-resources';
import type { InMemoryReservationsRepository } from './in-memory-reservations.repository';
import type { InMemoryResourcesRepository } from './in-memory-resources.repository';
import type { InMemorySlotsRepository } from './in-memory-slots.repository';
import { reservationsSnapshot, slotsSnapshot } from './snapshots';

export class InMemorySlotAvailabilityReader extends SlotAvailabilityReader {
  constructor(
    private readonly slots: InMemorySlotsRepository,
    private readonly resources: InMemoryResourcesRepository,
    private readonly reservations: InMemoryReservationsRepository,
  ) {
    super();
  }

  async listFree(query: FreeSlotsQuery) {
    const { start, end } = saoPauloDayRange(query.date);
    const [slots, reservations] = await Promise.all([
      slotsSnapshot(this.slots),
      reservationsSnapshot(this.reservations),
    ]);
    const occupied = new Set(
      reservations.filter((r) => occupiesSlot(r.status)).map((r) => r.slotId),
    );

    const items = [];
    for (const slot of slots) {
      const startsAt = slot.window.startsAt;
      if (slot.isRemoved || occupied.has(slot.id.toString())) continue;
      if (startsAt <= query.now) continue;
      if (startsAt < start || startsAt >= end) continue;

      const resource = await this.resources.findById(slot.resourceId.toString());
      if (!resource) continue;
      if (query.resourceType && resource.type !== query.resourceType) continue;
      if (query.resourceId && resource.id.toString() !== query.resourceId) continue;
      if (
        query.partySize !== undefined &&
        resource.capacity !== null &&
        resource.capacity < query.partySize
      ) {
        continue;
      }
      items.push({ slot, resource });
    }

    return items.sort(
      (a, b) =>
        a.slot.window.startsAt.getTime() - b.slot.window.startsAt.getTime() ||
        compareNamesPtBr(a.resource.name, b.resource.name),
    );
  }
}
