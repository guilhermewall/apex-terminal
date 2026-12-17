import { describe, expect, it } from 'vitest';
import { makeReservationsReadWorld } from '@test/support/reservations-read-world';
import { viewer } from '@test/support/reservations-world';
import { ReservationNotFoundError } from './errors/reservation-not-found.error';
import { GetReservationByIdUseCase } from './get-reservation-by-id.use-case';

describe('GetReservationByIdUseCase', () => {
  it('devolve a reserva com slot, recurso e criador', async () => {
    const w = makeReservationsReadWorld();
    const r = w.addResource({ slug: 'gate' });
    const slot = w.addSlot(r.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    const reservation = w.addReservation(slot.id, { createdBy: 'user-1' });

    const result = await new GetReservationByIdUseCase(w.details).execute({
      actor: viewer,
      id: reservation.id.toString(),
    });

    expect(result.isRight()).toBe(true);
    expect(result.value).toMatchObject({
      details: { resource: { slug: 'gate' }, createdBy: { name: 'Ana Agente' } },
    });
  });

  it('devolve ReservationNotFoundError quando não existe', async () => {
    const w = makeReservationsReadWorld();

    const result = await new GetReservationByIdUseCase(w.details).execute({
      actor: viewer,
      id: 'nope',
    });

    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(ReservationNotFoundError);
  });
});

describe('InMemoryReservationDetailsReader fixtures', () => {
  it('lança quando o criador não está cadastrado nos fixtures', async () => {
    const w = makeReservationsReadWorld();
    const r = w.addResource();
    const slot = w.addSlot(r.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    const reservation = w.addReservation(slot.id, { createdBy: 'ghost' });

    await expect(w.details.findById(reservation.id.toString())).rejects.toThrow(/ghost/);
  });
});
