import { describe, expect, it } from 'vitest';
import { OCCUPYING_STATUSES, occupiesSlot } from './reservation-occupancy';

describe('reservation occupancy', () => {
  it('CONFIRMED, CHECKED_IN e COMPLETED ocupam o slot (R1)', () => {
    expect([...OCCUPYING_STATUSES]).toEqual(['CONFIRMED', 'CHECKED_IN', 'COMPLETED']);
    for (const s of OCCUPYING_STATUSES) expect(occupiesSlot(s)).toBe(true);
  });

  it('PENDING e CANCELLED não ocupam', () => {
    expect(occupiesSlot('PENDING')).toBe(false);
    expect(occupiesSlot('CANCELLED')).toBe(false);
  });
});
