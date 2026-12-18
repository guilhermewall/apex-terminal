import { describe, expect, it } from 'vitest';
import type { SlotBoardRow } from '@/modules/slots/domain/slot/application/repositories/slot-board.reader';
import { makeResource } from '@test/factories/make-resource';
import { makeSlot } from '@test/factories/make-slot';
import { SlotBoardPresenter } from './slot-board.presenter';

describe('SlotBoardPresenter', () => {
  it('mapeia criador e data de criação do slot', () => {
    const createdAt = new Date('2026-12-10T12:12:00Z');
    const slot = makeSlot({ createdBy: 'user-1', createdAt });
    const rows: SlotBoardRow[] = [
      {
        resource: makeResource(),
        slots: [
          {
            slot,
            status: 'FREE',
            pendingCount: 0,
            reservationId: null,
            createdByName: 'Paulo Reis',
          },
        ],
      },
    ];

    const body = SlotBoardPresenter.toHTTP('2026-12-18', rows);

    expect(body.resources[0]!.slots[0]).toMatchObject({
      createdAt: '2026-12-10T12:12:00.000Z',
      createdBy: { id: 'user-1', name: 'Paulo Reis' },
    });
  });
});
