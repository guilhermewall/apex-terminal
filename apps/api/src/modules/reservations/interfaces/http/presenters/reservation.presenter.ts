import type { ReservationResponse } from '@apex/contracts';
import type { Actor } from '@/core/types/actor';
import type { ReservationDetails } from '@/modules/reservations/domain/reservation/application/repositories/reservation-details.reader';
import { ResourcePresenter } from '@/modules/slots/interfaces/http/presenters/resource.presenter';
import { SlotPresenter } from '@/modules/slots/interfaces/http/presenters/slot.presenter';

const iso = (date: Date | null): string | null => (date ? date.toISOString() : null);

export class ReservationPresenter {
  /**
   * Exatamente as chaves de `reservationResponse`. O documento do passageiro sai mascarado
   * (`***.982.247-**`) para todo mundo, exceto ADMIN (CPF formatado `529.982.247-25`). `isExpired` usa o `now` recebido (relógio
   * do servidor), nunca o do cliente.
   */
  static toHttp(
    { reservation, slot, resource, createdBy }: ReservationDetails,
    viewer: Actor,
    now: Date,
  ): ReservationResponse {
    const document = reservation.passenger.document;
    return {
      id: reservation.id.toString(),
      code: reservation.code.value,
      status: reservation.status,
      isExpired: reservation.isExpired(now, slot.window.startsAt),
      partySize: reservation.partySize?.value ?? null,
      notes: reservation.notes,
      passenger: {
        fullName: reservation.passenger.fullName,
        document: viewer.role === 'ADMIN' ? document.formatted() : document.masked(),
        email: reservation.passenger.email.value,
        aircraftRegistration: reservation.passenger.aircraftRegistration,
      },
      slot: SlotPresenter.toHTTP(slot),
      resource: ResourcePresenter.toHTTP(resource),
      createdBy: { id: createdBy.id, name: createdBy.name },
      cancellationReason: reservation.cancellationReason,
      createdAt: reservation.createdAt.toISOString(),
      updatedAt: reservation.updatedAt.toISOString(),
      confirmedAt: iso(reservation.confirmedAt),
      checkedInAt: iso(reservation.checkedInAt),
      completedAt: iso(reservation.completedAt),
      cancelledAt: iso(reservation.cancelledAt),
    };
  }
}
