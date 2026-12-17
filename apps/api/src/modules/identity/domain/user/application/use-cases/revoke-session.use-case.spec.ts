import { beforeEach, describe, expect, it } from 'vitest';
import { makeIdentityWorld } from '@test/support/identity-world';
import { AuthenticateUserUseCase } from './authenticate-user.use-case';
import { RefreshSessionUseCase } from './refresh-session.use-case';
import { RevokeSessionUseCase } from './revoke-session.use-case';

describe('RevokeSessionUseCase', () => {
  let w: ReturnType<typeof makeIdentityWorld>;
  let sut: RevokeSessionUseCase;
  let refresh: RefreshSessionUseCase;
  let login: string;

  beforeEach(async () => {
    w = makeIdentityWorld();
    sut = new RevokeSessionUseCase(w.refreshTokens, w.tokenHasher, w.transactions, w.dates);
    refresh = new RefreshSessionUseCase(
      w.users,
      w.refreshTokens,
      w.encrypter,
      w.tokenGenerator,
      w.tokenHasher,
      w.transactions,
      w.dates,
      w.options,
    );
    w.addUser();
    const auth = new AuthenticateUserUseCase(
      w.users,
      w.refreshTokens,
      w.comparer,
      w.encrypter,
      w.tokenGenerator,
      w.tokenHasher,
      w.dates,
      w.options,
    );
    const session = await auth.execute({ email: 'ana@apex.test', password: 'Apex@2026!' });
    if (!session.isRight()) throw new Error('login falhou');
    login = session.value.refreshToken;
  });

  it('revoga a família inteira, inclusive tokens já rotacionados', async () => {
    const rotated = await refresh.execute({ refreshToken: login });
    if (!rotated.isRight()) throw new Error('refresh falhou');

    const result = await sut.execute({ refreshToken: rotated.value.refreshToken });

    expect(result.isRight()).toBe(true);
    expect(w.refreshTokens.items).toHaveLength(2);
    expect(w.refreshTokens.items.every((t) => t.revokedAt !== null)).toBe(true);
    const after = await refresh.execute({ refreshToken: rotated.value.refreshToken });
    expect(after.isLeft() && after.value.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('é idempotente: repetir não muda o instante da revogação nem falha', async () => {
    await sut.execute({ refreshToken: login });
    const revokedAt = w.refreshTokens.items[0]!.revokedAt;
    w.dates.advance(5_000);

    const again = await sut.execute({ refreshToken: login });

    expect(again.isRight()).toBe(true);
    expect(w.refreshTokens.items[0]!.revokedAt).toEqual(revokedAt);
  });

  it('token desconhecido também é sucesso, sem tocar em nada', async () => {
    const result = await sut.execute({ refreshToken: 'desconhecido' });

    expect(result.isRight()).toBe(true);
    expect(w.refreshTokens.items[0]!.revokedAt).toBeNull();
  });
});
