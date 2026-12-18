import { describe, expect, it } from 'vitest';
import { LoginFailureLimiter, normalizeLoginEmail } from './login-failure-limiter';

const T0 = 1_000_000;

describe('LoginFailureLimiter', () => {
  const make = () => new LoginFailureLimiter({ limit: 3, ttlSeconds: 60 });
  const reserveN = (limiter: LoginFailureLimiter, n: number, now = T0) =>
    Array.from({ length: n }, () => limiter.tryReserve('a@apex.dev', now));

  it('reserva até o limite; a seguinte é recusada com o tempo até a janela fechar', () => {
    const limiter = make();
    expect(reserveN(limiter, 3).every((r) => r.reserved)).toBe(true);
    expect(limiter.tryReserve('a@apex.dev', T0 + 10_000)).toEqual({
      reserved: false,
      retryAfterSeconds: 50,
    });
    expect(limiter.tryReserve('a@apex.dev', T0 + 59_500)).toEqual({
      reserved: false,
      retryAfterSeconds: 1,
    });
  });

  it('tentativas simultâneas reservam antes do resultado: só `limit` passam', () => {
    const limiter = make();
    const results = reserveN(limiter, 10);
    expect(results.filter((r) => r.reserved)).toHaveLength(3);
  });

  it('estornar devolve a vaga (login certo ou outro erro não conta)', () => {
    const limiter = make();
    reserveN(limiter, 3);
    limiter.refund('a@apex.dev', T0 + 1000);
    expect(limiter.tryReserve('a@apex.dev', T0 + 2000).reserved).toBe(true);
    expect(limiter.tryReserve('a@apex.dev', T0 + 2000).reserved).toBe(false);
  });

  it('estornar tudo fecha a janela: a próxima falha abre uma nova', () => {
    const limiter = make();
    reserveN(limiter, 1);
    limiter.refund('a@apex.dev', T0 + 1000);
    reserveN(limiter, 3, T0 + 50_000);
    expect(limiter.tryReserve('a@apex.dev', T0 + 61_000)).toEqual({
      reserved: false,
      retryAfterSeconds: 49,
    });
  });

  it('depois da janela libera de novo, e estorno de janela vencida é ignorado', () => {
    const limiter = make();
    reserveN(limiter, 3);
    limiter.refund('a@apex.dev', T0 + 60_000);
    expect(reserveN(limiter, 3, T0 + 60_000).every((r) => r.reserved)).toBe(true);
    expect(limiter.tryReserve('a@apex.dev', T0 + 60_000).reserved).toBe(false);
  });

  it('cada e-mail tem o seu balde', () => {
    const limiter = make();
    reserveN(limiter, 3);
    expect(limiter.tryReserve('b@apex.dev', T0).reserved).toBe(true);
  });
});

describe('normalizeLoginEmail', () => {
  it('ignora caixa e espaços; sem e-mail em texto devolve undefined', () => {
    expect(normalizeLoginEmail({ email: ' Ana@Apex.DEV ' })).toBe('ana@apex.dev');
    expect(normalizeLoginEmail({ email: '   ' })).toBeUndefined();
    expect(normalizeLoginEmail({ email: 42 })).toBeUndefined();
    expect(normalizeLoginEmail(undefined)).toBeUndefined();
  });
});
