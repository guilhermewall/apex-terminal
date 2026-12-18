import { reservationResponse } from '@apex/contracts';
import { describe, expect, it } from 'vitest';
import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import type { Actor } from '@/core/types/actor';
import { makePassenger, makeReservation } from '@test/factories/make-reservation';
import { makeResource } from '@test/factories/make-resource';
import { makeSlot } from '@test/factories/make-slot';
import { Document } from '../../../domain/reservation/enterprise/entities/value-objects/document';
import { ReservationPresenter } from './reservation.presenter';

const slot = makeSlot();
const details = (
  passengerDocument = '52998224725',
  status: 'PENDING' | 'CONFIRMED' = 'PENDING',
) => ({
  reservation: makeReservation({
    slotId: slot.id.toString(),
    status,
    passenger: makePassenger({ document: Document.restore(passengerDocument) }),
  }),
  slot,
  resource: makeResource({}, new UniqueEntityId()),
  createdBy: { id: 'user-1', name: 'Marina Alves' },
});
const as = (role: Actor['role']): Actor => ({ userId: 'u', role });
const before = new Date(slot.window.startsAt.getTime() - 3_600_000);
const after = new Date(slot.window.startsAt.getTime() + 1);

describe('ReservationPresenter', () => {
  it('produz exatamente as chaves de reservationResponse, e o resultado passa no schema', () => {
    const out = ReservationPresenter.toHttp(details(), as('AGENT'), before);

    expect(Object.keys(out).sort()).toEqual(Object.keys(reservationResponse.shape).sort());
    expect(reservationResponse.safeParse(out).success).toBe(true);
    expect(Object.keys(out.passenger).sort()).toEqual([
      'aircraftRegistration',
      'document',
      'email',
      'fullName',
    ]);
  });

  it.each(['AGENT', 'VIEWER'] as const)('%s vê o CPF mascarado', (role) => {
    const out = ReservationPresenter.toHttp(details(), as(role), before);

    expect(out.passenger.document).toBe('***.982.247-**');
    expect(JSON.stringify(out)).not.toContain('52998224725');
  });

  it('ADMIN vê o documento completo: CPF formatado e passaporte como está', () => {
    expect(ReservationPresenter.toHttp(details(), as('ADMIN'), before).passenger.document).toBe(
      '529.982.247-25',
    );
    expect(
      ReservationPresenter.toHttp(details('AB1234567'), as('ADMIN'), before).passenger.document,
    ).toBe('AB1234567');
  });

  it('passaporte mantém só os 3 últimos caracteres para quem não é ADMIN', () => {
    const out = ReservationPresenter.toHttp(details('AB1234567'), as('AGENT'), before);

    expect(out.passenger.document).toBe('******567');
  });

  it('isExpired usa o `now` recebido: só PENDING com slot já iniciado', () => {
    expect(ReservationPresenter.toHttp(details(), as('AGENT'), before).isExpired).toBe(false);
    expect(ReservationPresenter.toHttp(details(), as('AGENT'), after).isExpired).toBe(true);
    expect(
      ReservationPresenter.toHttp(details('52998224725', 'CONFIRMED'), as('AGENT'), after)
        .isExpired,
    ).toBe(false);
  });
});
