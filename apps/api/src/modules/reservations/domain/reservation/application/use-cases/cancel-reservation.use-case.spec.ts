import { beforeEach, describe, expect, it } from 'vitest';
import { makeReservation } from '@test/factories/make-reservation';
import { admin, agent, makeReservationsWorld, viewer } from '@test/support/reservations-world';
import { CancelReservationUseCase } from './cancel-reservation.use-case';

const SLOT_START = new Date('2026-12-18T17:00:00Z');
const FOUR_HOURS = 4 * 3_600_000;

describe('CancelReservationUseCase', () => {
  let world: ReturnType<typeof makeReservationsWorld>;
  let sut: CancelReservationUseCase;

  const reservation = (status: 'PENDING' | 'CONFIRMED' = 'CONFIRMED') => {
    const r = makeReservation({ slotId: world.slot.id.toString(), status });
    world.reservations.items.push(r);
    return r;
  };

  beforeEach(() => {
    world = makeReservationsWorld();
    sut = new CancelReservationUseCase(
      world.reservations,
      world.slots,
      world.transactions,
      world.domainEvents,
      world.dates,
    );
  });

  it('VIEWER recebe ForbiddenActionError, mesmo com id inexistente', async () => {
    const result = await sut.execute({ actor: viewer, reservationId: 'nao-existe', reason: null });

    expect(result.value).toMatchObject({ code: 'FORBIDDEN_ACTION' });
  });

  it('retorna ReservationNotFoundError para id inexistente', async () => {
    const result = await sut.execute({ actor: agent, reservationId: 'nao-existe', reason: null });

    expect(result.value).toMatchObject({ code: 'RESERVATION_NOT_FOUND' });
  });

  it('slot inexistente: SLOT_NOT_FOUND', async () => {
    const r = makeReservation({ slotId: 'fantasma', status: 'CONFIRMED' });
    world.reservations.items.push(r);

    const result = await sut.execute({
      actor: agent,
      reservationId: r.id.toString(),
      reason: null,
    });

    expect(result.value).toMatchObject({ code: 'SLOT_NOT_FOUND' });
  });

  it.each([agent, admin])('$role cancela PENDING e CONFIRMED', async (actor) => {
    for (const status of ['PENDING', 'CONFIRMED'] as const) {
      const r = reservation(status);
      const result = await sut.execute({ actor, reservationId: r.id.toString(), reason: null });

      expect(result.isRight()).toBe(true);
      expect(await world.stored(r)).toMatchObject({
        status: 'CANCELLED',
        cancelledBy: actor.userId,
      });
    }
  });

  it('cancelar exatamente em startsAt - 4h é permitido', async () => {
    world.dates.set(new Date(SLOT_START.getTime() - FOUR_HOURS));
    const r = reservation();

    const result = await sut.execute({
      actor: agent,
      reservationId: r.id.toString(),
      reason: null,
    });

    expect(result.isRight()).toBe(true);
  });

  it('recusa a menos de 4h (CancellationWindowClosedError), 1 ms depois do limite', async () => {
    world.dates.set(new Date(SLOT_START.getTime() - FOUR_HOURS + 1));
    const r = reservation();
    const events = world.spy('reservation.cancelled');

    const result = await sut.execute({ actor: agent, reservationId: r.id.toString(), reason: 'x' });

    expect(result.value).toMatchObject({ code: 'CANCELLATION_WINDOW_CLOSED' });
    expect((await world.stored(r)).status).toBe('CONFIRMED');
    expect(events).toEqual({ pre: 0, post: 0 });
  });

  it('grava motivo opcional, aparado', async () => {
    const r = reservation();

    await sut.execute({
      actor: agent,
      reservationId: r.id.toString(),
      reason: '  Passageiro desistiu  ',
    });

    expect((await world.stored(r)).cancellationReason).toBe('Passageiro desistiu');
  });

  it.each([null, '', '   '])('motivo %j vira null', async (reason) => {
    const r = reservation();

    await sut.execute({ actor: agent, reservationId: r.id.toString(), reason });

    expect((await world.stored(r)).cancellationReason).toBeNull();
  });

  it('reserva já cancelada: RESERVATION_IMMUTABLE', async () => {
    const r = makeReservation({ slotId: world.slot.id.toString(), status: 'CANCELLED' });
    world.reservations.items.push(r);

    const result = await sut.execute({
      actor: agent,
      reservationId: r.id.toString(),
      reason: null,
    });

    expect(result.value).toMatchObject({ code: 'RESERVATION_IMMUTABLE' });
  });

  it('despacha reservation.cancelled pré e pós-commit, uma vez', async () => {
    const r = reservation();
    const events = world.spy('reservation.cancelled');

    await sut.execute({ actor: agent, reservationId: r.id.toString(), reason: null });

    expect(events).toEqual({ pre: 1, post: 1 });
  });
});
