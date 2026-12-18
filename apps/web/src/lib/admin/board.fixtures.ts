import type { SlotBoardResponse } from '@apex/contracts';

/**
 * Board de exemplo para as specs do admin, com os dados do protótipo (AdminSlots.dc.html:211-245):
 * Sala VIP Aurora e Hangar 3 em 17/12/2026, mais um slot que atravessa a meia-noite.
 */
export const DAY = '2026-12-17';

/** HH:MM de São Paulo (UTC−3) em 17/12 → ISO UTC; `nextDay` = 18/12. */
export const at = (time: string, nextDay = false) => {
  const [h, m] = time.split(':').map(Number) as [number, number];
  return new Date(Date.UTC(2026, 11, nextDay ? 18 : 17, h + 3, m)).toISOString();
};

export const AURORA = 'a0000000-0000-4000-8000-000000000001';
export const H3 = 'a0000000-0000-4000-8000-000000000005';
const resource = (id: string, name: string, type: 'VIP_LOUNGE' | 'HANGAR') => ({
  id,
  slug: name.toLowerCase().replace(/\s+/g, '-'),
  name,
  type,
  capacity: type === 'HANGAR' ? null : 12,
  capacityLabel: type === 'HANGAR' ? '1 aeronave, até Global 7500' : null,
  location: '',
  description: '',
  amenities: [],
  coverImage: '',
  gallery: [],
});
export type BoardSlot = SlotBoardResponse['resources'][number]['slots'][number];
export const slot = (
  id: string,
  a: string,
  b: string,
  status: BoardSlot['status'],
  extra: Partial<BoardSlot> = {},
): BoardSlot => ({
  id,
  startsAt: at(a),
  endsAt: b === '00:30' ? at(b, true) : at(b),
  status,
  pendingCount: 0,
  reservationId: null,
  createdAt: '2026-12-10T12:12:00.000Z',
  createdBy: { id: 'u1', name: 'Paulo Reis' },
  ...extra,
});

export const S_COMPLETED = 'b0000000-0000-4000-8000-000000000001';
export const S_FREE = 'b0000000-0000-4000-8000-000000000002';
export const S_PENDING = 'b0000000-0000-4000-8000-000000000003';
export const S_CHECKIN = 'b0000000-0000-4000-8000-000000000014';
export const S_H3_FREE = 'b0000000-0000-4000-8000-000000000015';
export const S_LATE = 'b0000000-0000-4000-8000-000000000016';

export const board: SlotBoardResponse = {
  date: DAY,
  resources: [
    {
      resource: resource(AURORA, 'Sala VIP Aurora', 'VIP_LOUNGE'),
      slots: [
        slot(S_COMPLETED, '09:00', '10:00', 'COMPLETED', { reservationId: 'r1' }),
        slot(S_FREE, '13:00', '14:00', 'FREE'),
        slot(S_PENDING, '15:00', '16:00', 'PENDING', { pendingCount: 3 }),
      ],
    },
    {
      resource: resource(H3, 'Hangar 3', 'HANGAR'),
      slots: [
        slot(S_CHECKIN, '11:00', '13:00', 'CHECKED_IN', { reservationId: 'r14' }),
        slot(S_H3_FREE, '14:00', '16:00', 'FREE'),
        slot(S_LATE, '23:00', '00:30', 'PENDING', { pendingCount: 1 }),
      ],
    },
  ],
};
