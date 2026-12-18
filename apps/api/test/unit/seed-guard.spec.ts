import { describe, expect, it } from 'vitest';
import { assertSeedAllowed, SEED_CONFIRM_VALUE } from '../../prisma/seed-guard';

describe('assertSeedAllowed', () => {
  it('libera fora de produção, sem confirmação', () => {
    expect(() => assertSeedAllowed({ NODE_ENV: 'development' })).not.toThrow();
    expect(() => assertSeedAllowed({ NODE_ENV: 'test' })).not.toThrow();
    expect(() => assertSeedAllowed({})).not.toThrow();
  });

  it('recusa em produção sem SEED_CONFIRM, com mensagem em pt-BR que diz como confirmar', () => {
    expect(() => assertSeedAllowed({ NODE_ENV: 'production' })).toThrowError(/APAGA os dados/);
    expect(() => assertSeedAllowed({ NODE_ENV: 'production' })).toThrowError(
      `SEED_CONFIRM=${SEED_CONFIRM_VALUE}`,
    );
  });

  it('recusa em produção com SEED_CONFIRM errado', () => {
    expect(() => assertSeedAllowed({ NODE_ENV: 'production', SEED_CONFIRM: 'yes' })).toThrowError(
      /APAGA os dados/,
    );
  });

  it('libera em produção só com SEED_CONFIRM=apex-reset', () => {
    expect(SEED_CONFIRM_VALUE).toBe('apex-reset');
    expect(() =>
      assertSeedAllowed({ NODE_ENV: 'production', SEED_CONFIRM: 'apex-reset' }),
    ).not.toThrow();
  });
});
