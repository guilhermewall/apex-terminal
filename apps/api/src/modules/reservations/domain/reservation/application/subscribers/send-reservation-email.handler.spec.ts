import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeMailer } from '@test/fakes/fake-mailer';
import { makeCode, makePassenger, makeReservation } from '@test/factories/make-reservation';
import { InMemoryReservationDetailsReader } from '@test/in-memory/in-memory-reservation-details.reader';
import { makeReservationsWorld } from '@test/support/reservations-world';
import { Email } from '../../enterprise/entities/value-objects/email';
import { ReservationCancelled } from '../../enterprise/events/reservation-cancelled.event';
import { ReservationConfirmed } from '../../enterprise/events/reservation-confirmed.event';
import { SendReservationEmailHandler } from './send-reservation-email.handler';

describe('SendReservationEmailHandler', () => {
  let world: ReturnType<typeof makeReservationsWorld>;
  let mailer: FakeMailer;
  let logger: { info: ReturnType<typeof vi.fn>; debug: ReturnType<typeof vi.fn> };
  let sut: SendReservationEmailHandler;

  const reserve = (over: Parameters<typeof makeReservation>[0] = {}) => {
    const r = makeReservation({ slotId: world.slot.id.toString(), ...over });
    world.reservations.items.push(r);
    return r;
  };
  const confirmedEvent = (r: ReturnType<typeof makeReservation>) =>
    new ReservationConfirmed({
      reservationId: r.id.toString(),
      code: r.code.value,
      slotId: r.slotId,
      fromStatus: 'PENDING',
      toStatus: 'CONFIRMED',
      actorId: 'agent-1',
      reason: null,
      occurredAt: new Date('2026-12-17T12:00:00Z'),
    });

  beforeEach(() => {
    // Slot padrão: 2026-12-18T17:00Z..19:00Z = 14:00..16:00 em São Paulo.
    world = makeReservationsWorld({ name: 'Salão <VIP> & Cia' });
    mailer = new FakeMailer();
    logger = { info: vi.fn(), debug: vi.fn() };
    const details = new InMemoryReservationDetailsReader(
      world.reservations,
      world.slots,
      world.resources,
      new Map([['user-1', 'Ana Agente']]),
    );
    sut = new SendReservationEmailHandler(details, mailer, logger);
  });

  it('e-mail de confirmação vai para o passageiro principal com assunto exato', async () => {
    const r = reserve({ code: makeCode('APX-K7QM') });

    await sut.handle(confirmedEvent(r));

    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]!.to).toBe('maria@example.com');
    expect(mailer.sent[0]!.subject).toBe(
      'Reserva APX-K7QM confirmada: Salão <VIP> & Cia, 18/12 14:00',
    );
    expect(mailer.sent[0]!.text).toContain('APX-K7QM');
    expect(mailer.sent[0]!.text).toContain('Maria Souza');
  });

  it('escapa valores do usuário no HTML (nome do passageiro, observações, recurso)', async () => {
    const r = reserve({
      passenger: makePassenger({ fullName: '<script>alert(1)</script>' }),
      notes: '"><img src=x onerror=1>',
    });

    await sut.handle(confirmedEvent(r));

    const { html } = mailer.sent[0]!;
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('Salão <VIP>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('Salão &lt;VIP&gt; &amp; Cia');
  });

  it('e-mail de cancelamento: assunto exato', async () => {
    const r = reserve({
      code: makeCode('APX-K7QM'),
      status: 'CANCELLED',
      cancellationReason: 'Mudança de planos',
      cancellationCause: 'USER',
    });

    await sut.handle(
      new ReservationCancelled({
        reservationId: r.id.toString(),
        code: r.code.value,
        slotId: r.slotId,
        fromStatus: 'PENDING',
        toStatus: 'CANCELLED',
        actorId: 'agent-1',
        reason: 'Mudança de planos',
        occurredAt: new Date('2026-12-17T12:00:00Z'),
      }),
    );

    expect(mailer.sent[0]!.subject).toBe('Reserva APX-K7QM cancelada');
    expect(mailer.sent[0]!.text).toContain('Mudança de planos');
  });

  it('cancelamento por conflito (R12) avisa o passageiro sem expor o código do vencedor', async () => {
    const r = reserve({
      status: 'CANCELLED',
      cancellationReason: 'Conflito: slot confirmado para APX-ZZZZ',
      cancellationCause: 'SLOT_CONFLICT',
    });

    await sut.handle(
      new ReservationCancelled({
        reservationId: r.id.toString(),
        code: r.code.value,
        slotId: r.slotId,
        fromStatus: 'PENDING',
        toStatus: 'CANCELLED',
        actorId: null,
        reason: 'Conflito: slot confirmado para APX-ZZZZ',
        cause: 'SLOT_CONFLICT',
        occurredAt: new Date('2026-12-17T12:00:00Z'),
      }),
    );

    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]!.text).toContain('outra reserva');
    expect(mailer.sent[0]!.text).not.toContain('APX-ZZZZ');
  });

  it('sem e-mail do passageiro: não envia e loga em debug', async () => {
    const r = reserve({ passenger: makePassenger({ email: Email.restore('') }) });

    await sut.handle(confirmedEvent(r));

    expect(mailer.sent).toHaveLength(0);
    expect(logger.debug).toHaveBeenCalledTimes(1);
  });

  it('reserva que sumiu entre o commit e o handler: não envia e loga em debug', async () => {
    const r = makeReservation();

    await sut.handle(confirmedEvent(r));

    expect(mailer.sent).toHaveLength(0);
    expect(logger.debug).toHaveBeenCalledTimes(1);
  });

  it('falha do Mailer propaga (o DomainEvents pós-commit é quem engole e loga)', async () => {
    const r = reserve();
    mailer.failWith = new Error('smtp caiu');

    await expect(sut.handle(confirmedEvent(r))).rejects.toThrow('smtp caiu');
  });
});
