import { occupiesSlot } from '@apex/contracts';
import { saoPauloDayRange } from '@/core/time/sao-paulo-day';
import {
  type ListSlotsByDayQuery,
  SlotAvailabilityReader,
  type SlotWithAvailability,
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

  private async occupiedSlotIds(): Promise<Set<string>> {
    const reservations = await reservationsSnapshot(this.reservations);
    return new Set(reservations.filter((r) => occupiesSlot(r.status)).map((r) => r.slotId));
  }

  async listByDay(query: ListSlotsByDayQuery): Promise<SlotWithAvailability[]> {
    const { start, end } = saoPauloDayRange(query.date);
    const slots = await slotsSnapshot(this.slots);
    const occupied = await this.occupiedSlotIds();

    const items: SlotWithAvailability[] = [];
    for (const slot of slots) {
      const startsAt = slot.window.startsAt;
      const available = !occupied.has(slot.id.toString());
      if (slot.isRemoved || startsAt <= query.now) continue;
      if (!available && query.availability === 'free') continue;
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
      items.push({ slot, resource, available });
    }

    return items.sort(
      (a, b) =>
        a.slot.window.startsAt.getTime() - b.slot.window.startsAt.getTime() ||
        compareNamesPtBr(a.resource.name, b.resource.name),
    );
  }

  async findById(id: string, now: Date): Promise<SlotWithAvailability | null> {
    const slots = await slotsSnapshot(this.slots);
    const slot = slots.find((s) => s.id.toString() === id);
    if (!slot || slot.isRemoved) return null;
    const resource = await this.resources.findById(slot.resourceId.toString());
    if (!resource) return null;
    const occupied = await this.occupiedSlotIds();
    const available = slot.window.startsAt > now && !occupied.has(id);
    return { slot, resource, available };
  }
}
