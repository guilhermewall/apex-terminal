import { ErrorCode, type ReservationStatus } from '@apex/contracts';
import { describe, expect, it } from 'vitest';
import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import type { Actor } from '@/core/types/actor';
import {
  makeCode,
  makePartySize,
  makePassenger,
  makeReservation,
} from '@test/factories/make-reservation';
import { InvalidStatusTransitionError } from './errors/invalid-status-transition.error';
import { CancellationWindowClosedError } from './errors/cancellation-window-closed.error';
import { CheckInWindowError } from './errors/check-in-window.error';
import { ReservationImmutableError } from './errors/reservation-immutable.error';
import { ReservationNotStartedError } from './errors/reservation-not-started.error';
import { SlotAlreadyStartedError } from './errors/slot-already-started.error';
import { Reservation } from './reservation';

const HOUR = 3_600_000;
const startsAt = new Date('2026-12-18T17:00:00.000Z');
const endsAt = new Date('2026-12-18T19:00:00.000Z');
const slot = { startsAt, endsAt };
const before = (ms: number): Date => new Date(startsAt.getTime() - ms);
const after = (ms: number): Date => new Date(startsAt.getTime() + ms);

const admin: Actor = { userId: 'admin-1', role: 'ADMIN' };
const operator: Actor = { userId: 'op-1', role: 'AGENT' };

const ALL_STATUSES: ReservationStatus[] = [
  'PENDING',
  'CONFIRMED',
  'CHECKED_IN',
  'COMPLETED',
  'CANCELLED',
];

/** Foto de tudo que uma transição pode alterar, para provar que a falha não muda nada. */
function snapshot(r: Reservation) {
  return {
    status: r.status,
    confirmedBy: r.confirmedBy,
    checkedInBy: r.checkedInBy,
    completedBy: r.completedBy,
    cancelledBy: r.cancelledBy,
    cancellationReason: r.cancellationReason,
    updatedAt: r.updatedAt.getTime(),
    confirmedAt: r.confirmedAt?.getTime() ?? null,
    checkedInAt: r.checkedInAt?.getTime() ?? null,
    completedAt: r.completedAt?.getTime() ?? null,
    cancelledAt: r.cancelledAt?.getTime() ?? null,
    events: r.domainEvents.length,
  };
}

type Action = {
  name: string;
  /** Instante em que a regra de tempo da ação está satisfeita. */
  validNow: Date;
  allowedFrom: ReservationStatus[];
  to: ReservationStatus;
  run: (r: Reservation, now: Date) => { isLeft(): boolean; value: unknown };
};

const actions: Action[] = [
  {
    name: 'confirm',
    validNow: before(5 * HOUR),
    allowedFrom: ['PENDING'],
    to: 'CONFIRMED',
    run: (r, now) => r.confirm(admin, now, startsAt),
  },
  {
    name: 'checkIn',
    validNow: before(HOUR),
    allowedFrom: ['CONFIRMED'],
    to: 'CHECKED_IN',
    run: (r, now) => r.checkIn(operator, now, slot),
  },
  {
    name: 'complete',
    validNow: after(HOUR),
    allowedFrom: ['CHECKED_IN'],
    to: 'COMPLETED',
    run: (r, now) => r.complete(operator, now, startsAt),
  },
  {
    name: 'cancel',
    validNow: before(10 * HOUR),
    allowedFrom: ['PENDING', 'CONFIRMED'],
    to: 'CANCELLED',
    run: (r, now) => r.cancel(admin, now, startsAt, 'Mudança de planos'),
  },
];

describe('Reservation', () => {
  describe('criação', () => {
    it('nasce PENDING e registra ReservationCreated', () => {
      const now = new Date('2026-12-17T12:00:00Z');
      const r = Reservation.create(
        {
          code: makeCode(),
          slotId: 'slot-1',
          passenger: makePassenger(),
          partySize: makePartySize(3),
          notes: 'Bagagem extra',
          createdBy: 'user-1',
        },
        now,
      );

      expect(r.status).toBe('PENDING');
      expect(r.createdBy).toBe('user-1');
      expect(r.createdAt).toEqual(now);
      expect(r.updatedAt).toEqual(now);
      expect(r.confirmedAt).toBeNull();
      expect(r.cancellationReason).toBeNull();
      expect(r.domainEvents).toHaveLength(1);
      const [event] = r.domainEvents;
      expect(event).toMatchObject({
        name: 'reservation.created',
        reservationId: r.id.toString(),
        code: 'APX-K7QM',
        slotId: 'slot-1',
        fromStatus: null,
        toStatus: 'PENDING',
        actorId: 'user-1',
        actorKind: 'USER',
        reason: null,
        occurredAt: now,
      });
      expect(event?.aggregateId().equals(r.id)).toBe(true);
    });

    it('aceita um id explícito (seed determinístico) e o evento carrega esse id', () => {
      const id = new UniqueEntityId('3f1c2a4e-5b6d-4e8f-9a0b-1c2d3e4f5a6b');
      const r = Reservation.create(
        {
          code: makeCode(),
          slotId: 'slot-1',
          passenger: makePassenger(),
          partySize: makePartySize(3),
          notes: null,
          createdBy: 'user-1',
        },
        new Date('2026-12-17T12:00:00Z'),
        id,
      );

      expect(r.id.toString()).toBe('3f1c2a4e-5b6d-4e8f-9a0b-1c2d3e4f5a6b');
      expect(r.domainEvents[0]).toMatchObject({
        reservationId: '3f1c2a4e-5b6d-4e8f-9a0b-1c2d3e4f5a6b',
      });
    });

    it('restore não registra eventos', () => {
      expect(makeReservation().domainEvents).toHaveLength(0);
    });

    it('aceita partySize nulo (recurso sem capacidade)', () => {
      expect(makeReservation({ partySize: null }).partySize).toBeNull();
    });
  });

  describe('transições válidas', () => {
    it('confirma PENDING e registra ReservationConfirmed com actorId', () => {
      const r = makeReservation();
      const now = before(5 * HOUR);

      const result = r.confirm(admin, now, startsAt);

      expect(result.isRight()).toBe(true);
      expect(r.status).toBe('CONFIRMED');
      expect(r.confirmedBy).toBe('admin-1');
      expect(r.confirmedAt).toEqual(now);
      expect(r.updatedAt).toEqual(now);
      expect(r.domainEvents).toHaveLength(1);
      expect(r.domainEvents[0]).toMatchObject({
        name: 'reservation.confirmed',
        fromStatus: 'PENDING',
        toStatus: 'CONFIRMED',
        actorId: 'admin-1',
        actorKind: 'USER',
        occurredAt: now,
      });
    });

    it('faz check-in de CONFIRMED e registra ReservationCheckedIn', () => {
      const r = makeReservation({ status: 'CONFIRMED' });
      const now = before(HOUR);

      expect(r.checkIn(operator, now, slot).isRight()).toBe(true);

      expect(r.status).toBe('CHECKED_IN');
      expect(r.checkedInBy).toBe('op-1');
      expect(r.checkedInAt).toEqual(now);
      expect(r.updatedAt).toEqual(now);
      expect(r.domainEvents[0]).toMatchObject({
        name: 'reservation.checked_in',
        fromStatus: 'CONFIRMED',
        toStatus: 'CHECKED_IN',
        actorId: 'op-1',
      });
    });

    it('conclui CHECKED_IN e registra ReservationCompleted', () => {
      const r = makeReservation({ status: 'CHECKED_IN' });
      const now = after(30 * 60_000);

      expect(r.complete(operator, now, startsAt).isRight()).toBe(true);

      expect(r.status).toBe('COMPLETED');
      expect(r.completedBy).toBe('op-1');
      expect(r.completedAt).toEqual(now);
      expect(r.updatedAt).toEqual(now);
      expect(r.domainEvents[0]).toMatchObject({
        name: 'reservation.completed',
        fromStatus: 'CHECKED_IN',
        toStatus: 'COMPLETED',
      });
    });

    it.each<ReservationStatus>(['PENDING', 'CONFIRMED'])(
      'cancela %s, grava motivo e registra ReservationCancelled',
      (status) => {
        const r = makeReservation({ status });
        const now = before(6 * HOUR);

        expect(r.cancel(admin, now, startsAt, 'Voo cancelado').isRight()).toBe(true);

        expect(r.status).toBe('CANCELLED');
        expect(r.cancelledBy).toBe('admin-1');
        expect(r.cancelledAt).toEqual(now);
        expect(r.cancellationReason).toBe('Voo cancelado');
        expect(r.updatedAt).toEqual(now);
        expect(r.domainEvents[0]).toMatchObject({
          name: 'reservation.cancelled',
          fromStatus: status,
          toStatus: 'CANCELLED',
          actorId: 'admin-1',
          reason: 'Voo cancelado',
        });
      },
    );

    it('cancela sem motivo (reason nulo)', () => {
      const r = makeReservation();
      expect(r.cancel(admin, before(6 * HOUR), startsAt, null).isRight()).toBe(true);
      expect(r.cancellationReason).toBeNull();
      expect(r.domainEvents[0]).toMatchObject({ reason: null });
    });

    it('percorre o ciclo completo PENDING → CONFIRMED → CHECKED_IN → COMPLETED com um evento por passo', () => {
      const r = makeReservation();
      expect(r.confirm(admin, before(5 * HOUR), startsAt).isRight()).toBe(true);
      expect(r.checkIn(operator, before(HOUR), slot).isRight()).toBe(true);
      expect(r.complete(operator, after(HOUR), startsAt).isRight()).toBe(true);

      expect(r.domainEvents.map((e) => e.name)).toEqual([
        'reservation.confirmed',
        'reservation.checked_in',
        'reservation.completed',
      ]);
    });
  });

  describe('matriz de transições proibidas (5 status × 4 ações)', () => {
    for (const action of actions) {
      for (const status of ALL_STATUSES) {
        const allowed = action.allowedFrom.includes(status);

        if (allowed) {
          it(`${action.name} a partir de ${status} é permitido e vai para ${action.to}`, () => {
            const r = makeReservation({ status });
            expect(action.run(r, action.validNow).isLeft()).toBe(false);
            expect(r.status).toBe(action.to);
            expect(r.domainEvents).toHaveLength(1);
          });
          continue;
        }

        const immutable = status === 'COMPLETED' || status === 'CANCELLED';
        const ErrorClass = immutable ? ReservationImmutableError : InvalidStatusTransitionError;

        it(`${action.name} a partir de ${status} retorna ${ErrorClass.name} e não altera nada`, () => {
          const r = makeReservation({ status });
          const before = snapshot(r);

          const result = action.run(r, action.validNow);

          expect(result.isLeft()).toBe(true);
          expect(result.value).toBeInstanceOf(ErrorClass);
          expect((result.value as { code: string }).code).toBe(
            immutable ? ErrorCode.RESERVATION_IMMUTABLE : ErrorCode.INVALID_STATUS_TRANSITION,
          );
          expect(snapshot(r)).toEqual(before);
        });
      }
    }

    it('a checagem de imutabilidade vem antes da de tempo', () => {
      const r = makeReservation({ status: 'COMPLETED' });
      // fora de qualquer janela: ainda assim é imutável, não erro de tempo
      expect(r.cancel(admin, after(10 * HOUR), startsAt, null).value).toBeInstanceOf(
        ReservationImmutableError,
      );
      expect(r.confirm(admin, after(10 * HOUR), startsAt).value).toBeInstanceOf(
        ReservationImmutableError,
      );
    });

    it('a checagem de status vem antes da de tempo', () => {
      // CONFIRMED depois do início: confirm é erro de status, não SlotAlreadyStarted
      expect(
        makeReservation({ status: 'CONFIRMED' }).confirm(admin, after(HOUR), startsAt).value,
      ).toBeInstanceOf(InvalidStatusTransitionError);
      // PENDING fora da janela: checkIn é erro de status, não CheckInWindow
      expect(makeReservation().checkIn(operator, before(10 * HOUR), slot).value).toBeInstanceOf(
        InvalidStatusTransitionError,
      );
      // CONFIRMED antes do início: complete é erro de status, não NotStarted
      expect(
        makeReservation({ status: 'CONFIRMED' }).complete(operator, before(HOUR), startsAt).value,
      ).toBeInstanceOf(InvalidStatusTransitionError);
      // CHECKED_IN dentro da janela de 4h: cancel é erro de status
      expect(
        makeReservation({ status: 'CHECKED_IN' }).cancel(admin, before(HOUR), startsAt, null).value,
      ).toBeInstanceOf(InvalidStatusTransitionError);
    });
  });

  describe('regras de tempo (limites exatos)', () => {
    it('confirma 1ms antes do início e recusa exatamente no início (SlotAlreadyStartedError)', () => {
      expect(makeReservation().confirm(admin, before(1), startsAt).isRight()).toBe(true);

      const r = makeReservation();
      const snap = snapshot(r);
      const result = r.confirm(admin, startsAt, startsAt);
      expect(result.value).toBeInstanceOf(SlotAlreadyStartedError);
      expect((result.value as SlotAlreadyStartedError).code).toBe(ErrorCode.SLOT_ALREADY_STARTED);
      expect(snapshot(r)).toEqual(snap);
    });

    it('não confirma depois que o slot começou (SlotAlreadyStartedError)', () => {
      expect(makeReservation().confirm(admin, after(HOUR), startsAt).value).toBeInstanceOf(
        SlotAlreadyStartedError,
      );
    });

    it('permite check-in exatamente 2h antes do início e recusa 1ms antes disso', () => {
      expect(
        makeReservation({ status: 'CONFIRMED' })
          .checkIn(operator, before(2 * HOUR), slot)
          .isRight(),
      ).toBe(true);

      const r = makeReservation({ status: 'CONFIRMED' });
      const snap = snapshot(r);
      const result = r.checkIn(operator, before(2 * HOUR + 1), slot);
      expect(result.value).toBeInstanceOf(CheckInWindowError);
      expect((result.value as CheckInWindowError).code).toBe(ErrorCode.CHECK_IN_WINDOW);
      expect(snapshot(r)).toEqual(snap);
    });

    it('recusa check-in 2h01 antes do início', () => {
      expect(
        makeReservation({ status: 'CONFIRMED' }).checkIn(operator, before(2 * HOUR + 60_000), slot)
          .value,
      ).toBeInstanceOf(CheckInWindowError);
    });

    it('permite check-in 1ms antes do fim e recusa exatamente no fim (janela semiaberta)', () => {
      expect(
        makeReservation({ status: 'CONFIRMED' })
          .checkIn(operator, new Date(endsAt.getTime() - 1), slot)
          .isRight(),
      ).toBe(true);
      expect(
        makeReservation({ status: 'CONFIRMED' }).checkIn(operator, endsAt, slot).value,
      ).toBeInstanceOf(CheckInWindowError);
    });

    it('permite check-in dentro do próprio slot (já iniciado)', () => {
      expect(
        makeReservation({ status: 'CONFIRMED' })
          .checkIn(operator, after(30 * 60_000), slot)
          .isRight(),
      ).toBe(true);
    });

    it('conclui exatamente no início e recusa 1ms antes (ReservationNotStartedError)', () => {
      expect(
        makeReservation({ status: 'CHECKED_IN' }).complete(operator, startsAt, startsAt).isRight(),
      ).toBe(true);

      const r = makeReservation({ status: 'CHECKED_IN' });
      const snap = snapshot(r);
      const result = r.complete(operator, before(1), startsAt);
      expect(result.value).toBeInstanceOf(ReservationNotStartedError);
      expect((result.value as ReservationNotStartedError).code).toBe(
        ErrorCode.RESERVATION_NOT_STARTED,
      );
      expect(snapshot(r)).toEqual(snap);
    });

    it('não conclui antes do início do slot (ReservationNotStartedError)', () => {
      expect(
        makeReservation({ status: 'CHECKED_IN' }).complete(operator, before(HOUR), startsAt).value,
      ).toBeInstanceOf(ReservationNotStartedError);
    });

    it.each<ReservationStatus>(['PENDING', 'CONFIRMED'])(
      'permite cancelar %s exatamente 4h antes do início',
      (status) => {
        expect(
          makeReservation({ status })
            .cancel(admin, before(4 * HOUR), startsAt, null)
            .isRight(),
        ).toBe(true);
      },
    );

    it.each<ReservationStatus>(['PENDING', 'CONFIRMED'])(
      'recusa cancelar %s 1ms depois do limite de 4h (CancellationWindowClosedError)',
      (status) => {
        const r = makeReservation({ status });
        const snap = snapshot(r);

        const result = r.cancel(admin, before(4 * HOUR - 1), startsAt, 'tarde');

        expect(result.value).toBeInstanceOf(CancellationWindowClosedError);
        expect((result.value as CancellationWindowClosedError).code).toBe(
          ErrorCode.CANCELLATION_WINDOW_CLOSED,
        );
        expect(snapshot(r)).toEqual(snap);
      },
    );

    it('permite cancelar 1ms antes do limite de 4h', () => {
      expect(
        makeReservation()
          .cancel(admin, before(4 * HOUR + 1), startsAt, null)
          .isRight(),
      ).toBe(true);
    });

    it('não permite cancelar CHECKED_IN', () => {
      expect(
        makeReservation({ status: 'CHECKED_IN' }).cancel(admin, before(10 * HOUR), startsAt, null)
          .value,
      ).toBeInstanceOf(InvalidStatusTransitionError);
    });
  });

  describe('cancelDueToConflict', () => {
    const now = before(30 * 60_000); // dentro da janela de 4h: a regra não vale para o sistema

    it('ignora a janela de 4h e grava o motivo com o código vencedor', () => {
      const r = makeReservation();

      const result = r.cancelDueToConflict('APX-WIN2', now);

      expect(result.isRight()).toBe(true);
      expect(r.status).toBe('CANCELLED');
      expect(r.cancellationReason).toBe('Conflito: slot confirmado para APX-WIN2');
      expect(r.cancelledBy).toBeNull();
      expect(r.cancelledAt).toEqual(now);
      expect(r.updatedAt).toEqual(now);
      expect(r.domainEvents).toHaveLength(1);
      expect(r.domainEvents[0]).toMatchObject({
        name: 'reservation.cancelled',
        fromStatus: 'PENDING',
        toStatus: 'CANCELLED',
        actorId: null,
        actorKind: 'SYSTEM',
        reason: 'Conflito: slot confirmado para APX-WIN2',
        cause: 'SLOT_CONFLICT',
      });
    });

    it('grava a causa: cancel() = USER, cancelDueToConflict() = SLOT_CONFLICT, antes de cancelar = null', () => {
      const bySystem = makeReservation();
      const byAgent = makeReservation();
      const untouched = makeReservation();
      bySystem.cancelDueToConflict('APX-WIN2', now);
      byAgent.cancel(operator, before(10 * HOUR), startsAt, null);

      expect(bySystem.cancellationCause).toBe('SLOT_CONFLICT');
      expect(byAgent.cancellationCause).toBe('USER');
      expect(untouched.cancellationCause).toBeNull();
    });

    it('cancelada sem ator mas com causa USER não conta como conflito', () => {
      const r = makeReservation({
        status: 'CANCELLED',
        cancelledBy: null,
        cancellationCause: 'USER',
      });

      expect(r.wasCancelledByConflict).toBe(false);
    });

    it('wasCancelledByConflict distingue cancelamento do sistema do cancelamento de um agente', () => {
      const bySystem = makeReservation();
      bySystem.cancelDueToConflict('APX-WIN2', now);
      const byAgent = makeReservation();
      byAgent.cancel(operator, before(10 * HOUR), startsAt, null);

      expect(bySystem.wasCancelledByConflict).toBe(true);
      expect(byAgent.wasCancelledByConflict).toBe(false);
      expect(makeReservation().wasCancelledByConflict).toBe(false);
    });

    it.each<ReservationStatus>(['CONFIRMED', 'CHECKED_IN'])(
      'recusa %s com InvalidStatusTransitionError e não altera nada',
      (status) => {
        const r = makeReservation({ status });
        const snap = snapshot(r);
        expect(r.cancelDueToConflict('APX-WIN2', now).value).toBeInstanceOf(
          InvalidStatusTransitionError,
        );
        expect(snapshot(r)).toEqual(snap);
      },
    );

    it.each<ReservationStatus>(['COMPLETED', 'CANCELLED'])(
      'recusa %s com ReservationImmutableError e não altera nada',
      (status) => {
        const r = makeReservation({ status });
        const snap = snapshot(r);
        expect(r.cancelDueToConflict('APX-WIN2', now).value).toBeInstanceOf(
          ReservationImmutableError,
        );
        expect(snapshot(r)).toEqual(snap);
      },
    );
  });

  describe('isExpired', () => {
    it('é true para PENDING com slot já iniciado (inclusive no instante exato do início)', () => {
      const r = makeReservation();
      expect(r.isExpired(startsAt, startsAt)).toBe(true);
      expect(r.isExpired(after(HOUR), startsAt)).toBe(true);
    });

    it('é false para PENDING antes do início (1ms antes)', () => {
      expect(makeReservation().isExpired(before(1), startsAt)).toBe(false);
    });

    it.each<ReservationStatus>(['CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED'])(
      'é false para %s mesmo com slot iniciado',
      (status) => {
        expect(makeReservation({ status }).isExpired(after(HOUR), startsAt)).toBe(false);
      },
    );
  });

  describe('encapsulamento', () => {
    it('restore copia as Dates: mutar o original depois não altera a reserva', () => {
      const createdAt = new Date('2026-12-17T12:00:00Z');
      const confirmedAt = new Date('2026-12-17T13:00:00Z');
      const r = makeReservation({ status: 'CONFIRMED', createdAt, confirmedAt });
      createdAt.setFullYear(1999);
      confirmedAt.setFullYear(1999);
      expect(r.createdAt.getFullYear()).toBe(2026);
      expect(r.confirmedAt?.getFullYear()).toBe(2026);
    });

    it('mutar a Date devolvida pelos getters não altera a reserva', () => {
      const r = makeReservation();
      r.createdAt.setFullYear(1999);
      expect(r.createdAt.getFullYear()).toBe(2026);
    });

    it('a Date passada em now não fica compartilhada com a reserva', () => {
      const r = makeReservation();
      const now = before(5 * HOUR);
      r.confirm(admin, now, startsAt);
      now.setFullYear(1999);
      expect(r.confirmedAt?.getFullYear()).toBe(2026);
      expect(r.updatedAt.getFullYear()).toBe(2026);
    });
  });
});
