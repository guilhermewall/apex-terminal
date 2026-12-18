import type { ReservationStatus, Role } from '@apex/contracts';
import { describe, expect, it } from 'vitest';
import { reservationActions } from './actions-policy';

const H = 3_600_000;
const startsAt = new Date('2026-12-17T18:00:00Z');
const endsAt = new Date(startsAt.getTime() + H);
const at = (offsetMs: number) => new Date(startsAt.getTime() + offsetMs);

function run(
  status: ReservationStatus,
  now: Date,
  opts: { role?: Role; isExpired?: boolean } = {},
) {
  return reservationActions({
    role: opts.role ?? 'AGENT',
    reservation: {
      status,
      isExpired: opts.isExpired ?? false,
      slot: { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() },
    } as Parameters<typeof reservationActions>[0]['reservation'],
    now,
  });
}

describe('reservationActions', () => {
  it('VIEWER não vê nenhuma ação em nenhum status', () => {
    for (const status of [
      'PENDING',
      'CONFIRMED',
      'CHECKED_IN',
      'COMPLETED',
      'CANCELLED',
    ] as const) {
      const a = run(status, at(-10 * H), { role: 'VIEWER' });
      expect([a.confirm.visible, a.checkIn.visible, a.complete.visible, a.cancel.visible]).toEqual([
        false,
        false,
        false,
        false,
      ]);
    }
  });

  it('ADMIN e AGENT têm a mesma política', () => {
    expect(run('CONFIRMED', at(-10 * H), { role: 'ADMIN' })).toEqual(
      run('CONFIRMED', at(-10 * H), { role: 'AGENT' }),
    );
  });

  describe('PENDING', () => {
    it('mostra confirmar e cancelar', () => {
      const a = run('PENDING', at(-10 * H));
      expect(a.confirm).toEqual({ visible: true, enabled: true });
      expect(a.cancel).toEqual({ visible: true, enabled: true });
      expect(a.checkIn.visible).toBe(false);
      expect(a.complete.visible).toBe(false);
    });

    it('expirada: confirmar oculto, só cancelar', () => {
      const a = run('PENDING', at(1), { isExpired: true });
      expect(a.confirm.visible).toBe(false);
      expect(a.cancel.visible).toBe(true);
    });
  });

  describe('CONFIRMED', () => {
    it('mostra check-in e cancelar, nunca confirmar nem concluir', () => {
      const a = run('CONFIRMED', at(-10 * H));
      expect(a.checkIn.visible).toBe(true);
      expect(a.cancel.visible).toBe(true);
      expect(a.confirm.visible).toBe(false);
      expect(a.complete.visible).toBe(false);
    });

    it('check-in: fechado 1 ms antes de startsAt - 2 h, aberto exatamente em startsAt - 2 h', () => {
      const early = run('CONFIRMED', at(-2 * H - 1)).checkIn;
      expect(early).toEqual({
        visible: true,
        enabled: false,
        reason: 'O check-in abre 2 h antes do início.',
      });
      expect(run('CONFIRMED', at(-2 * H)).checkIn).toEqual({ visible: true, enabled: true });
    });

    it('check-in: aberto até 1 ms antes de endsAt, fechado em endsAt', () => {
      expect(run('CONFIRMED', new Date(endsAt.getTime() - 1)).checkIn.enabled).toBe(true);
      const closed = run('CONFIRMED', endsAt).checkIn;
      expect(closed.enabled).toBe(false);
      expect(closed.reason).toBe('O check-in fechou: o horário já terminou.');
    });

    it('cancelar: habilitado exatamente em startsAt - 4 h (limite inclusivo)', () => {
      expect(run('CONFIRMED', at(-4 * H)).cancel).toEqual({ visible: true, enabled: true });
    });

    it('cancelar: bloqueado 1 ms depois, com o tempo restante', () => {
      const c = run('CONFIRMED', at(-4 * H + 1)).cancel;
      expect(c.visible).toBe(true);
      expect(c.enabled).toBe(false);
      expect(c.reason).toBe(
        'Cancelamento fechado: faltam menos de 4 h para o início (faltam 3 h 59 min).',
      );
    });

    it('cancelar: tempo restante de 2 h 40 min como no protótipo', () => {
      const c = run('CONFIRMED', at(-(2 * H + 40 * 60_000))).cancel;
      expect(c.reason).toBe(
        'Cancelamento fechado: faltam menos de 4 h para o início (faltam 2 h 40 min).',
      );
    });

    it('cancelar: depois do início o horário já começou', () => {
      const c = run('CONFIRMED', at(0)).cancel;
      expect(c.enabled).toBe(false);
      expect(c.reason).toBe('Cancelamento fechado: o horário já começou.');
    });
  });

  describe('CHECKED_IN', () => {
    it('mostra só concluir', () => {
      const a = run('CHECKED_IN', at(0));
      expect(a.complete.visible).toBe(true);
      expect(a.confirm.visible).toBe(false);
      expect(a.checkIn.visible).toBe(false);
      expect(a.cancel.visible).toBe(false);
    });

    it('concluir: bloqueado 1 ms antes de startsAt, habilitado em startsAt', () => {
      expect(run('CHECKED_IN', at(-1)).complete).toEqual({
        visible: true,
        enabled: false,
        reason: 'A conclusão só é possível depois do início do horário.',
      });
      expect(run('CHECKED_IN', at(0)).complete).toEqual({ visible: true, enabled: true });
    });
  });

  it.each(['COMPLETED', 'CANCELLED'] as const)('%s não mostra nada', (status) => {
    const a = run(status, at(-10 * H));
    expect(a.confirm.visible).toBe(false);
    expect(a.checkIn.visible).toBe(false);
    expect(a.complete.visible).toBe(false);
    expect(a.cancel.visible).toBe(false);
  });
});
