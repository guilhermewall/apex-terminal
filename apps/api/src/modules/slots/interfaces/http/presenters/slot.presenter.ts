import type { PublicSlotResponse, SlotResponse, SlotSummary } from '@apex/contracts';
import type { SlotWithAvailability } from '@/modules/slots/domain/slot/application/repositories/slot-availability.reader';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import { ResourcePresenter } from './resource.presenter';

export class SlotPresenter {
  /** Datas em ISO 8601 UTC; sem nenhum dado de reserva. */
  static toHTTP(slot: Slot): SlotSummary {
    return {
      id: slot.id.toString(),
      resourceId: slot.resourceId.toString(),
      startsAt: slot.window.startsAt.toISOString(),
      endsAt: slot.window.endsAt.toISOString(),
    };
  }

  /** Consulta pública: o resumo mais `available`, o único dado derivado de reservas. */
  static toAvailabilityHTTP(slot: Slot, available: boolean): SlotResponse {
    return { ...SlotPresenter.toHTTP(slot), available };
  }

  static toPublicHTTP({ slot, resource, available }: SlotWithAvailability): PublicSlotResponse {
    return {
      ...SlotPresenter.toAvailabilityHTTP(slot, available),
      resource: ResourcePresenter.toHTTP(resource),
    };
  }
}
