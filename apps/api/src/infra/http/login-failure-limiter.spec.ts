import { describe, expect, it } from 'vitest';
import { LoginFailureLimiter, normalizeLoginEmail } from './login-failure-limiter';

const T0 = 1_000_000;

describe('LoginFailureLimiter', () => {
  const make = () => new LoginFailureLimiter({ limit: 3, ttlSeconds: 60 });

  it('libera enquanto as falhas não chegam ao limite', () => {
    const limiter = make();
    limiter.recordFailure('a@apex.dev', T0);
    limiter.recordFailure('a@apex.dev', T0 + 1000);
    expect(limiter.retryAfterSeconds('a@apex.dev', T0 + 2000)).toBeNull();
  });

  it('no limite bloqueia até o fim da janela aberta pela primeira falha', () => {
    const limiter = make();
    for (let i = 0; i < 3; i++) limiter.recordFailure('a@apex.dev', T0 + i * 1000);
    expect(limiter.retryAfterSeconds('a@apex.dev', T0 + 10_000)).toBe(50);
    expect(limiter.retryAfterSeconds('a@apex.dev', T0 + 59_500)).toBe(1);
    expect(limiter.retryAfterSeconds('a@apex.dev', T0 + 60_000)).toBeNull();
  });

  it('depois da janela, a próxima falha abre uma janela nova', () => {
    const limiter = make();
    for (let i = 0; i < 3; i++) limiter.recordFailure('a@apex.dev', T0);
    limiter.recordFailure('a@apex.dev', T0 + 61_000);
    expect(limiter.retryAfterSeconds('a@apex.dev', T0 + 61_000)).toBeNull();
  });

  it('cada e-mail tem o seu balde', () => {
    const limiter = make();
    for (let i = 0; i < 3; i++) limiter.recordFailure('a@apex.dev', T0);
    expect(limiter.retryAfterSeconds('b@apex.dev', T0)).toBeNull();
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
