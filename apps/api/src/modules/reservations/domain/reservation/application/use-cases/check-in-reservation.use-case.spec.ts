import { beforeEach, describe, expect, it } from 'vitest';
import { makeReservation } from '@test/factories/make-reservation';
import { admin, agent, makeReservationsWorld, viewer } from '@test/support/reservations-world';
import { CheckInReservationUseCase } from './check-in-reservation.use-case';

describe('CheckInReservationUseCase', () => {
  let world: ReturnType<typeof makeReservationsWorld>;
  let sut: CheckInReservationUseCase;

  const confirmed = () => {
    const r = makeReservation({ slotId: world.slot.id.toString(), status: 'CONFIRMED' });
    world.reservations.items.push(r);
    return r;
  };

  beforeEach(() => {
    world = makeReservationsWorld();
    // slot 17:00Z-19:00Z do dia 18; check-in abre às 15:00Z
    world.dates.set(new Date('2026-12-18T15:00:00Z'));
    sut = new CheckInReservationUseCase(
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
    const r = makeReservation({ slotId: 'fantasma', status: 'CONFIRMED' });
    world.reservations.items.push(r);

    const result = await sut.execute({ actor: agent, reservationId: r.id.toString() });

    expect(result.value).toMatchObject({ code: 'SLOT_NOT_FOUND' });
  });

  it.each([agent, admin])('$role faz check-in e fica registrado', async (actor) => {
    const r = confirmed();

    const result = await sut.execute({ actor, reservationId: r.id.toString() });

    expect(result.isRight()).toBe(true);
    expect(await world.stored(r)).toMatchObject({
      status: 'CHECKED_IN',
      checkedInBy: actor.userId,
    });
  });

  it('antes da abertura da janela: CHECK_IN_WINDOW e nada despachado', async () => {
    world.dates.set(new Date('2026-12-18T14:59:59.999Z'));
    const r = confirmed();
    const events = world.spy('reservation.checked_in');

    const result = await sut.execute({ actor: agent, reservationId: r.id.toString() });

    expect(result.value).toMatchObject({ code: 'CHECK_IN_WINDOW' });
    expect((await world.stored(r)).status).toBe('CONFIRMED');
    expect(events).toEqual({ pre: 0, post: 0 });
  });

  it('reserva PENDING não faz check-in: INVALID_STATUS_TRANSITION', async () => {
    const r = makeReservation({ slotId: world.slot.id.toString() });
    world.reservations.items.push(r);

    const result = await sut.execute({ actor: agent, reservationId: r.id.toString() });

    expect(result.value).toMatchObject({ code: 'INVALID_STATUS_TRANSITION' });
  });

  it('despacha reservation.checked_in pré (repositório) e pós-commit, uma vez', async () => {
    const r = confirmed();
    const events = world.spy('reservation.checked_in');

    await sut.execute({ actor: agent, reservationId: r.id.toString() });

    expect(events).toEqual({ pre: 1, post: 1 });
  });
});
