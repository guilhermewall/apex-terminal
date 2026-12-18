import { describe, expect, it, vi } from 'vitest';
import { DomainEvents } from '@/core/events/domain-events';
import { FakeMailer } from '@test/fakes/fake-mailer';
import { makeReservationsWorld, agent } from '@test/support/reservations-world';
import { makeCode, makeReservation } from '@test/factories/make-reservation';
import { InMemoryReservationHistoryRepository } from '@test/in-memory/in-memory-reservation-history.repository';
import { InMemoryReservationDetailsReader } from '@test/in-memory/in-memory-reservation-details.reader';
import { ConfirmReservationUseCase } from '../use-cases/confirm-reservation.use-case';
import { registerReservationHandlers } from './register-reservation-handlers';

function setup() {
  const world = makeReservationsWorld();
  const names = new Map([[agent.userId, 'Beto Agente']]);
  const history = new InMemoryReservationHistoryRepository(new Map([...names, ['user-1', 'Ana']]));
  const details = new InMemoryReservationDetailsReader(
    world.reservations,
    world.slots,
    world.resources,
    new Map([['user-1', 'Ana']]),
  );
  const mailer = new FakeMailer();
  const logger = { info: vi.fn(), debug: vi.fn() };
  const deps = { history, details, mailer, logger };
  const confirm = new ConfirmReservationUseCase(
    world.reservations,
    world.slots,
    world.transactions,
    world.domainEvents,
    world.dates,
  );
  const pending = (code: string) => {
    const r = makeReservation({ slotId: world.slot.id.toString(), code: makeCode(code) });
    world.reservations.items.push(r);
    return r;
  };
  return { world, deps, history, mailer, logger, confirm, pending };
}

describe('registerReservationHandlers', () => {
  it('confirmar com R12: histórico USER do vencedor e SYSTEM do perdedor, e e-mail para ambos', async () => {
    const { world, deps, history, mailer, logger, confirm, pending } = setup();
    registerReservationHandlers(world.domainEvents, deps);
    const winner = pending('APX-AAAA');
    const loser = pending('APX-BBBB');

    const result = await confirm.execute({ actor: agent, reservationId: winner.id.toString() });

    expect(result.isRight()).toBe(true);
    expect(history.items).toHaveLength(2);
    expect(history.items.find((h) => h.reservationId === winner.id.toString())).toMatchObject({
      toStatus: 'CONFIRMED',
      actorKind: 'USER',
      actorId: agent.userId,
    });
    expect(history.items.find((h) => h.reservationId === loser.id.toString())).toMatchObject({
      toStatus: 'CANCELLED',
      actorKind: 'SYSTEM',
      actorId: null,
    });
    expect(mailer.sent.map((m) => m.subject).sort()).toEqual([
      expect.stringMatching(/^Reserva APX-AAAA confirmada: /),
      'Reserva APX-BBBB cancelada',
    ]);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'reservation.confirmed', code: 'APX-AAAA' }),
    );
  });

  it('registrar duas vezes no mesmo DomainEvents não duplica handlers', async () => {
    const { world, deps, history, confirm, pending } = setup();
    registerReservationHandlers(world.domainEvents, deps);
    registerReservationHandlers(world.domainEvents, deps);
    const r = pending('APX-AAAA');

    await confirm.execute({ actor: agent, reservationId: r.id.toString() });

    expect(history.items).toHaveLength(1);
  });

  it('instâncias de DomainEvents independentes não compartilham handlers', async () => {
    const { deps, history, confirm, pending } = setup();
    registerReservationHandlers(new DomainEvents(), deps); // outro app de teste
    const r = pending('APX-AAAA');

    await confirm.execute({ actor: agent, reservationId: r.id.toString() });

    expect(history.items).toHaveLength(0);
  });

  it('falha do histórico (pré-commit) propaga o erro e nenhum e-mail sai (o rollback real é coberto no e2e)', async () => {
    const { world, deps, history, mailer, confirm, pending } = setup();
    vi.spyOn(history, 'append').mockRejectedValue(new Error('disco cheio'));
    registerReservationHandlers(world.domainEvents, deps);
    const r = pending('APX-AAAA');

    await expect(confirm.execute({ actor: agent, reservationId: r.id.toString() })).rejects.toThrow(
      'disco cheio',
    );

    expect(mailer.sent).toHaveLength(0);
  });
});
