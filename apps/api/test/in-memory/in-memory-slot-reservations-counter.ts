import { SlotReservationsCounter } from '../../src/modules/slots/domain/slot/application/repositories/slot-reservations-counter';

export class InMemorySlotReservationsCounter extends SlotReservationsCounter {
  private readonly counts = new Map<string, number>();

  set(slotId: string, count: number): void {
    this.counts.set(slotId, count);
  }

  async countNonCancelled(slotId: string): Promise<number> {
    return this.counts.get(slotId) ?? 0;
  }
}
