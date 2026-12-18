import type { SlotBoardResponse } from '@apex/contracts';
import type { SlotBoardRow } from '@/modules/slots/domain/slot/application/repositories/slot-board.reader';
import { ResourcePresenter } from './resource.presenter';

export class SlotBoardPresenter {
  static toHTTP(date: string, rows: SlotBoardRow[]): SlotBoardResponse {
    return {
      date,
      resources: rows.map(({ resource, slots }) => ({
        resource: ResourcePresenter.toHTTP(resource),
        slots: slots.map((entry) => ({
          id: entry.slot.id.toString(),
          startsAt: entry.slot.window.startsAt.toISOString(),
          endsAt: entry.slot.window.endsAt.toISOString(),
          status: entry.status,
          pendingCount: entry.pendingCount,
          reservationId: entry.reservationId,
          createdAt: entry.slot.createdAt.toISOString(),
          createdBy: { id: entry.slot.createdBy, name: entry.createdByName },
        })),
      })),
    };
  }
}
