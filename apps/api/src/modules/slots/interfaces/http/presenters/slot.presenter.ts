import type { SlotResponse } from '@apex/contracts';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';

export class SlotPresenter {
  /** Datas em ISO 8601 UTC; sem nenhum dado de reserva. */
  static toHTTP(slot: Slot): SlotResponse {
    return {
      id: slot.id.toString(),
      resourceId: slot.resourceId.toString(),
      startsAt: slot.window.startsAt.toISOString(),
      endsAt: slot.window.endsAt.toISOString(),
    };
  }
}
