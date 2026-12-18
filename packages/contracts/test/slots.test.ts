import { describe, expect, it } from 'vitest';
import { listSlotsQuery, publicSlotResponse, slotResponse } from '../src';

describe('listSlotsQuery.availability', () => {
  it('assume "free" quando omitido e aceita "all"', () => {
    expect(listSlotsQuery.parse({ date: '2026-12-18' }).availability).toBe('free');
    expect(listSlotsQuery.parse({ date: '2026-12-18', availability: 'all' }).availability).toBe(
      'all',
    );
  });

  it('recusa valores fora do enum', () => {
    expect(listSlotsQuery.safeParse({ date: '2026-12-18', availability: 'busy' }).success).toBe(
      false,
    );
  });
});

describe('slotResponse.available', () => {
  const slot = {
    id: 's1',
    resourceId: 'r1',
    startsAt: '2026-12-18T13:00:00.000Z',
    endsAt: '2026-12-18T14:00:00.000Z',
  };

  it('é obrigatório e booleano', () => {
    expect(slotResponse.safeParse(slot).success).toBe(false);
    expect(slotResponse.safeParse({ ...slot, available: true }).success).toBe(true);
  });

  it('publicSlotResponse estende o slot com o recurso', () => {
    expect(Object.keys(publicSlotResponse.shape).sort()).toEqual(
      [...Object.keys(slotResponse.shape), 'resource'].sort(),
    );
  });
});
