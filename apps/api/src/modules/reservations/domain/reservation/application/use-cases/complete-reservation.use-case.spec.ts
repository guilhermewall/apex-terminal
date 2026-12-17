import { beforeEach, describe, expect, it } from 'vitest';
import { makeReservation } from '@test/factories/make-reservation';
import { admin, agent, makeReservationsWorld, viewer } from '@test/support/reservations-world';
import { CompleteReservationUseCase } from './complete-reservation.use-case';

describe('CompleteReservationUseCase', () => {
  let world: ReturnType<typeof makeReservationsWorld>;
  let sut: CompleteReservationUseCase;

  const checkedIn = () => {
    const r = makeReservation({ slotId: world.slot.id.toString(), status: 'CHECKED_IN' });
    world.reservations.items.push(r);
    return r;
  };

  beforeEach(() => {
    world = makeReservationsWorld();
    world.dates.set(new Date('2026-12-18T17:30:00Z')); // slot começou às 17:00Z
    sut = new CompleteReservationUseCase(
      world.reservations,
      world.slots,
      world.transactions,
      world.domainEvents,
      world.dates,
    );
  });

  it('VIEWER recebe ForbiddenActionError, mesmo com id inexistente', async () => {
    const result = await sut.execute({ actor: viewer, reservationId: 'nao-existe' });

    expect(result.value).toMatchObject({ code: 'FORBIDDEN_ACTION' });
  });

  it('retorna ReservationNotFoundError para id inexistente', async () => {
    const result = await sut.execute({ actor: agent, reservationId: 'nao-existe' });

    expect(result.value).toMatchObject({ code: 'RESERVATION_NOT_FOUND' });
  });

  it('slot inexistente: SLOT_NOT_FOUND', async () => {
    const r = makeReservation({ slotId: 'fantasma', status: 'CHECKED_IN' });
    world.reservations.items.push(r);

    const result = await sut.execute({ actor: agent, reservationId: r.id.toString() });

    expect(result.value).toMatchObject({ code: 'SLOT_NOT_FOUND' });
  });

  it.each([agent, admin])('$role conclui e fica registrado', async (actor) => {
    const r = checkedIn();

    const result = await sut.execute({ actor, reservationId: r.id.toString() });

    expect(result.isRight()).toBe(true);
    expect(await world.stored(r)).toMatchObject({ status: 'COMPLETED', completedBy: actor.userId });
  });

  it('antes do início do slot: RESERVATION_NOT_STARTED e nada despachado', async () => {
    world.dates.set(new Date('2026-12-18T16:59:59.999Z'));
    const r = checkedIn();
    const events = world.spy('reservation.completed');

    const result = await sut.execute({ actor: agent, reservationId: r.id.toString() });

    expect(result.value).toMatchObject({ code: 'RESERVATION_NOT_STARTED' });
    expect((await world.stored(r)).status).toBe('CHECKED_IN');
    expect(events).toEqual({ pre: 0, post: 0 });
  });

  it('reserva CONFIRMED não conclui sem check-in: INVALID_STATUS_TRANSITION', async () => {
    const r = makeReservation({ slotId: world.slot.id.toString(), status: 'CONFIRMED' });
    world.reservations.items.push(r);

    const result = await sut.execute({ actor: agent, reservationId: r.id.toString() });

    expect(result.value).toMatchObject({ code: 'INVALID_STATUS_TRANSITION' });
  });

  it('despacha reservation.completed pré e pós-commit, uma vez', async () => {
    const r = checkedIn();
    const events = world.spy('reservation.completed');

    await sut.execute({ actor: agent, reservationId: r.id.toString() });

    expect(events).toEqual({ pre: 1, post: 1 });
  });
});
