import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryReservationsRepository } from '@test/in-memory/in-memory-reservations.repository';
import { makeCode, makeReservation } from '@test/factories/make-reservation';
import { admin, agent, makeReservationsWorld, viewer } from '@test/support/reservations-world';
import { TrackingTransactionManager } from '@test/in-memory/tracking-transaction-manager';
import { ConfirmReservationUseCase } from './confirm-reservation.use-case';

/** Simula a corrida: a checagem amigável enxerga o slot livre, mas o índice único recusa o save. */
class RacingReservationsRepository extends InMemoryReservationsRepository {
  override async hasOccupying(): Promise<boolean> {
    return false;
  }
}

describe('ConfirmReservationUseCase', () => {
  let world: ReturnType<typeof makeReservationsWorld>;
  let sut: ConfirmReservationUseCase;

  const slotId = () => world.slot.id.toString();
  const pending = (code: string, extra: Partial<Parameters<typeof makeReservation>[0]> = {}) => {
    const r = makeReservation({ slotId: slotId(), code: makeCode(code), ...extra });
    world.reservations.items.push(r);
    return r;
  };
  const build = (reservations = world.reservations) =>
    new ConfirmReservationUseCase(
      reservations,
      world.slots,
      world.transactions,
      world.domainEvents,
      world.dates,
    );

  async function expectLoserUntouchedAndSlotSingleOccupied(loserId: string) {
    const reloaded = await world.reservations.findById(loserId);
    expect(reloaded?.status).toBe('PENDING');
    expect(reloaded?.domainEvents).toHaveLength(0);
    const occupying = world.reservations.items.filter((r) =>
      ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'].includes(r.status),
    );
    expect(occupying).toHaveLength(1);
  }

  beforeEach(() => {
    world = makeReservationsWorld();
    sut = build();
  });

  it('VIEWER recebe ForbiddenActionError e nada muda', async () => {
    const r = pending('APX-AAAA');

    const result = await sut.execute({ actor: viewer, reservationId: r.id.toString() });

    expect(result.value).toMatchObject({ code: 'FORBIDDEN_ACTION' });
    expect((await world.stored(r)).status).toBe('PENDING');
  });

  it('autorização vem antes do lookup: VIEWER com id inexistente recebe FORBIDDEN_ACTION', async () => {
    const result = await sut.execute({ actor: viewer, reservationId: 'nao-existe' });

    expect(result.value).toMatchObject({ code: 'FORBIDDEN_ACTION' });
  });

  it('reserva inexistente: RESERVATION_NOT_FOUND', async () => {
    const result = await sut.execute({ actor: agent, reservationId: 'nao-existe' });

    expect(result.value).toMatchObject({ code: 'RESERVATION_NOT_FOUND' });
  });

  it('slot da reserva inexistente: SLOT_NOT_FOUND', async () => {
    const r = makeReservation({ slotId: 'slot-fantasma' });
    world.reservations.items.push(r);

    const result = await sut.execute({ actor: agent, reservationId: r.id.toString() });

    expect(result.value).toMatchObject({ code: 'SLOT_NOT_FOUND' });
  });

  it.each(['AGENT', 'ADMIN'] as const)('%s confirma e registra quem confirmou', async (role) => {
    const r = pending('APX-AAAA');
    const actor = role === 'AGENT' ? agent : admin;

    const result = await sut.execute({ actor, reservationId: r.id.toString() });

    expect(result.isRight() && result.value.rejectedCount).toBe(0);
    expect(await world.stored(r)).toMatchObject({ status: 'CONFIRMED', confirmedBy: actor.userId });
  });

  it('recusa quando outra reserva já ocupa o slot (SlotAlreadyBookedError)', async () => {
    pending('APX-KWNR', { status: 'CONFIRMED' });
    const loser = pending('APX-LSRA');
    const confirmed = world.spy('reservation.confirmed');

    const result = await sut.execute({ actor: agent, reservationId: loser.id.toString() });

    expect(result.value).toMatchObject({ code: 'SLOT_ALREADY_BOOKED' });
    await expectLoserUntouchedAndSlotSingleOccupied(loser.id.toString());
    expect(confirmed).toEqual({ pre: 0, post: 0 });
  });

  it('perdedora já cancelada por conflito (R12) recebe SlotAlreadyBookedError, mesmo que o vencedor tenha saído', async () => {
    const winner = pending('APX-KWNR');
    const loser = pending('APX-LSRA');
    await sut.execute({ actor: agent, reservationId: winner.id.toString() });
    // O vencedor some do slot depois (cancelado): a perdedora continua sendo "horário tomado".
    const stored = await world.stored(winner);
    world.reservations.items = world.reservations.items.filter((r) => !r.id.equals(stored.id));

    const result = await sut.execute({ actor: agent, reservationId: loser.id.toString() });

    expect(result.value).toMatchObject({ code: 'SLOT_ALREADY_BOOKED' });
    expect((await world.stored(loser)).status).toBe('CANCELLED');
  });

  it('cancelada sem ator mas com causa USER (ex.: importada) NÃO vira 409: a causa é explícita, não inferida', async () => {
    const r = pending('APX-AAAA', {
      status: 'CANCELLED',
      cancelledBy: null,
      cancellationCause: 'USER',
    });

    const result = await sut.execute({ actor: agent, reservationId: r.id.toString() });

    expect(result.value).toMatchObject({ code: 'RESERVATION_IMMUTABLE' });
  });

  it('cancelada pelo agente (não por conflito) continua sendo transição inválida', async () => {
    const r = pending('APX-AAAA', {
      status: 'CANCELLED',
      cancelledBy: agent.userId,
      cancellationCause: 'USER',
    });

    const result = await sut.execute({ actor: agent, reservationId: r.id.toString() });

    expect(result.value).toMatchObject({ code: 'RESERVATION_IMMUTABLE' });
  });

  it.each(['CHECKED_IN', 'COMPLETED'] as const)(
    'outra reserva %s também ocupa o slot',
    async (status) => {
      pending('APX-KWNR', { status });
      const loser = pending('APX-LSRA');

      const result = await sut.execute({ actor: agent, reservationId: loser.id.toString() });

      expect(result.value).toMatchObject({ code: 'SLOT_ALREADY_BOOKED' });
    },
  );

  it('cancela os outros PENDING do slot por conflito e retorna rejectedCount=2', async () => {
    const winner = pending('APX-KWNR');
    const a = pending('APX-AAAA');
    const b = pending('APX-BBBB');

    const result = await sut.execute({ actor: agent, reservationId: winner.id.toString() });

    expect(result.isRight() && result.value.rejectedCount).toBe(2);
    expect((await world.stored(winner)).status).toBe('CONFIRMED');
    for (const loser of [a, b]) {
      expect(await world.stored(loser)).toMatchObject({
        status: 'CANCELLED',
        cancelledBy: null,
        cancellationReason: 'Conflito: slot confirmado para APX-KWNR',
      });
    }
  });

  it('não toca reservas de outros slots nem as já canceladas', async () => {
    const winner = pending('APX-KWNR');
    const elsewhere = makeReservation({ slotId: 'outro-slot', code: makeCode('APX-ELSE') });
    world.reservations.items.push(elsewhere);
    const cancelled = pending('APX-CNCL', { status: 'CANCELLED' });

    const result = await sut.execute({ actor: agent, reservationId: winner.id.toString() });

    expect(result.isRight() && result.value.rejectedCount).toBe(0);
    expect((await world.stored(elsewhere)).status).toBe('PENDING');
    expect((await world.stored(cancelled)).status).toBe('CANCELLED');
  });

  it('despacha reservation.confirmed pós-commit uma vez, e cancelled uma vez por perdedora', async () => {
    const winner = pending('APX-KWNR');
    pending('APX-AAAA');
    pending('APX-BBBB');
    const confirmed = world.spy('reservation.confirmed');
    const cancelled = world.spy('reservation.cancelled');

    const result = await sut.execute({ actor: agent, reservationId: winner.id.toString() });

    expect(result.isRight() && result.value.reservation.domainEvents).toHaveLength(0);
    expect(confirmed).toEqual({ pre: 1, post: 1 });
    expect(cancelled).toEqual({ pre: 2, post: 2 });
  });

  it('o pós-commit só roda depois do commit: dentro da transação ele ainda não disparou', async () => {
    const winner = pending('APX-KWNR');
    const seen: string[] = [];
    world.domainEvents.register(
      'reservation.confirmed',
      { handle: async () => void seen.push('post') },
      'post-commit',
    );
    const run = world.transactions.run.bind(world.transactions);
    world.transactions.run = async (work) => {
      const value = await run(work);
      seen.push('commit');
      return value;
    };

    await sut.execute({ actor: agent, reservationId: winner.id.toString() });

    expect(seen).toEqual(['commit', 'post']);
  });

  it('retorna SlotAlreadyBookedError quando o repositório acusa corrida e não despacha pós-commit', async () => {
    const racing = new RacingReservationsRepository(world.domainEvents);
    racing.items = world.reservations.items;
    const other = pending('APX-KWNR', { status: 'CONFIRMED' });
    const loser = pending('APX-LSRA');
    const confirmed = world.spy('reservation.confirmed');
    const cancelled = world.spy('reservation.cancelled');

    const result = await build(racing).execute({
      actor: agent,
      reservationId: loser.id.toString(),
    });

    expect(result.value).toMatchObject({ code: 'SLOT_ALREADY_BOOKED' });
    expect(confirmed).toEqual({ pre: 0, post: 0 });
    expect(cancelled).toEqual({ pre: 0, post: 0 });
    expect((await world.stored(other)).status).toBe('CONFIRMED');
    await expectLoserUntouchedAndSlotSingleOccupied(loser.id.toString());
  });

  it('a corrida perdida sai como left DEPOIS do rollback: nada é confirmado na transação', async () => {
    const racing = new RacingReservationsRepository(world.domainEvents);
    racing.items = world.reservations.items;
    pending('APX-KWNR', { status: 'CONFIRMED' });
    const loser = pending('APX-LSRA');
    const transactions = new TrackingTransactionManager();
    const useCase = new ConfirmReservationUseCase(
      racing,
      world.slots,
      transactions,
      world.domainEvents,
      world.dates,
    );

    const result = await useCase.execute({ actor: agent, reservationId: loser.id.toString() });

    expect(result.value).toMatchObject({ code: 'SLOT_ALREADY_BOOKED' });
    expect(transactions).toMatchObject({ rollbacks: 1, commits: 0 });
  });

  it('erro inesperado no save propaga (não vira left) e não despacha pós-commit', async () => {
    const r = pending('APX-KWNR');
    const confirmed = world.spy('reservation.confirmed');
    world.reservations.save = async () => {
      throw new Error('conexão caiu');
    };

    await expect(sut.execute({ actor: agent, reservationId: r.id.toString() })).rejects.toThrow(
      'conexão caiu',
    );
    expect(confirmed.post).toBe(0);
  });

  it('o que foi salvo não muda quando o chamador segue mutando o agregado que segurava', async () => {
    const winner = pending('APX-KWNR');

    const result = await sut.execute({ actor: agent, reservationId: winner.id.toString() });
    const held = result.isRight() ? result.value.reservation : null;
    held!.cancel(agent, world.dates.now(), world.slot.window.startsAt, 'sem salvar');

    expect(held!.status).toBe('CANCELLED');
    const persisted = await world.reservations.findById(winner.id.toString());
    expect(persisted).toMatchObject({ status: 'CONFIRMED', cancellationReason: null });
  });

  it('PENDING expirada (slot já começou) não pode ser confirmada', async () => {
    const r = pending('APX-AAAA');
    world.dates.set(new Date('2026-12-18T17:00:00Z'));

    const result = await sut.execute({ actor: agent, reservationId: r.id.toString() });

    expect(result.value).toMatchObject({ code: 'SLOT_ALREADY_STARTED' });
    expect((await world.stored(r)).status).toBe('PENDING');
  });

  it.each(['CONFIRMED', 'CANCELLED'] as const)(
    'reserva %s não pode ser confirmada de novo',
    async (status) => {
      // CANCELLED aqui é cancelamento do agente (com ator); o de conflito tem teste próprio.
      const r = pending('APX-AAAA', {
        status,
        cancelledBy: status === 'CANCELLED' ? 'agent-1' : null,
        cancellationCause: status === 'CANCELLED' ? 'USER' : null,
      });

      const result = await sut.execute({ actor: agent, reservationId: r.id.toString() });

      expect(result.isLeft()).toBe(true);
      expect(result.value).toMatchObject({
        code: status === 'CANCELLED' ? 'RESERVATION_IMMUTABLE' : 'INVALID_STATUS_TRANSITION',
      });
    },
  );

  it('perdedora cancelada por conflito não pode ser confirmada depois', async () => {
    const winner = pending('APX-KWNR');
    const loser = pending('APX-AAAA');

    await sut.execute({ actor: agent, reservationId: winner.id.toString() });
    const retry = await sut.execute({ actor: agent, reservationId: loser.id.toString() });

    expect(retry.isLeft()).toBe(true);
    expect((await world.stored(loser)).status).toBe('CANCELLED');
  });
});
