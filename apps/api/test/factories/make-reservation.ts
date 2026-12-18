import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import { Passenger } from '@/modules/reservations/domain/reservation/enterprise/entities/passenger';
import { Reservation } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation';
import { Document } from '@/modules/reservations/domain/reservation/enterprise/entities/value-objects/document';
import { Email } from '@/modules/reservations/domain/reservation/enterprise/entities/value-objects/email';
import { PartySize } from '@/modules/reservations/domain/reservation/enterprise/entities/value-objects/party-size';
import { ReservationCode } from '@/modules/reservations/domain/reservation/enterprise/entities/value-objects/reservation-code';

export type ReservationProps = Parameters<typeof Reservation.restore>[0];

function unwrap<T>(result: { isLeft(): boolean; value: unknown }): T {
  if (result.isLeft()) throw result.value;
  return result.value as T;
}

export function makeCode(raw = 'APX-K7QM'): ReservationCode {
  return unwrap<ReservationCode>(ReservationCode.create(raw));
}

export function makePartySize(n = 4): PartySize {
  return unwrap<PartySize>(PartySize.create(n));
}

export function makePassenger(
  override: Partial<Parameters<typeof Passenger.create>[0]> = {},
): Passenger {
  return unwrap<Passenger>(
    Passenger.create({
      fullName: 'Maria Souza',
      document: unwrap<Document>(Document.create('52998224725')),
      email: unwrap<Email>(Email.create('maria@example.com')),
      aircraftRegistration: 'PR-ABC',
      ...override,
    }),
  );
}

/** Reserva reidratada (sem eventos), por padrão PENDING. */
export function makeReservation(
  override: Partial<ReservationProps> = {},
  id?: UniqueEntityId,
): Reservation {
  return Reservation.restore(
    {
      code: makeCode(),
      slotId: new UniqueEntityId().toString(),
      passenger: makePassenger(),
      partySize: makePartySize(),
      status: 'PENDING',
      notes: null,
      createdBy: 'user-1',
      confirmedBy: null,
      checkedInBy: null,
      completedBy: null,
      cancelledBy: null,
      cancellationReason: null,
      cancellationCause: null,
      createdAt: new Date('2026-12-17T12:00:00Z'),
      updatedAt: new Date('2026-12-17T12:00:00Z'),
      confirmedAt: null,
      checkedInAt: null,
      completedAt: null,
      cancelledAt: null,
      ...override,
    },
    id,
  );
}
