import { beforeEach, describe, expect, it } from 'vitest';
import { FakeEncrypter } from '@test/fakes/fake-encrypter';
import { makeIdentityWorld } from '@test/support/identity-world';
import { AuthenticateUserUseCase, DUMMY_PASSWORD_HASH } from './authenticate-user.use-case';

describe('AuthenticateUserUseCase', () => {
  let w: ReturnType<typeof makeIdentityWorld>;
  let sut: AuthenticateUserUseCase;

  beforeEach(() => {
    w = makeIdentityWorld();
    sut = new AuthenticateUserUseCase(
      w.users,
      w.refreshTokens,
      w.comparer,
      w.encrypter,
      w.tokenGenerator,
      w.tokenHasher,
      w.dates,
      w.options,
    );
  });

  it('autentica com senha correta e emite access e refresh', async () => {
    const user = w.addUser({ role: 'ADMIN' });

    const result = await sut.execute({ email: 'ana@apex.test', password: 'Apex@2026!' });

    expect(result.isRight()).toBe(true);
    if (!result.isRight()) return;
    expect(result.value.user).toEqual({
      id: user.id.toString(),
      name: 'Ana Souza',
      email: 'ana@apex.test',
      role: 'ADMIN',
    });
    expect(FakeEncrypter.decode(result.value.accessToken)).toEqual({
      payload: { sub: user.id.toString(), role: 'ADMIN', name: 'Ana Souza' },
      expiresInSeconds: 900,
    });
    expect(result.value.refreshToken).toBe('raw-1');
  });

  it('guarda só o hash do refresh token, numa família nova, expirando em 7 dias', async () => {
    w.addUser();

    await sut.execute({ email: 'ana@apex.test', password: 'Apex@2026!' });
    await sut.execute({ email: 'ana@apex.test', password: 'Apex@2026!' });

    const [first, second] = w.refreshTokens.items;
    expect(first!.tokenHash).toBe('sha:raw-1');
    expect(JSON.stringify(w.refreshTokens.items)).not.toContain('"raw-1"');
    expect(first!.expiresAt).toEqual(new Date('2026-12-24T12:00:00.000Z'));
    expect(first!.familyId).not.toBe(second!.familyId);
    expect(first!.rotatedAt).toBeNull();
    expect(first!.revokedAt).toBeNull();
  });

  it('recusa senha errada e e-mail inexistente com a mesma mensagem', async () => {
    w.addUser();

    const wrongPassword = await sut.execute({ email: 'ana@apex.test', password: 'errada' });
    const unknownEmail = await sut.execute({ email: 'x@apex.test', password: 'Apex@2026!' });

    expect(wrongPassword.isLeft() && wrongPassword.value.message).toBe(
      'E-mail ou senha incorretos.',
    );
    expect(unknownEmail.isLeft() && unknownEmail.value.message).toBe('E-mail ou senha incorretos.');
    expect(unknownEmail.isLeft() && unknownEmail.value.code).toBe('INVALID_CREDENTIALS');
    expect(w.refreshTokens.items).toHaveLength(0);
  });

  it('e-mail inexistente ainda compara contra o hash descartável (anti-enumeração por tempo)', async () => {
    await sut.execute({ email: 'ninguem@apex.test', password: 'Apex@2026!' });

    expect(w.comparer.calls).toEqual([{ plain: 'Apex@2026!', hash: DUMMY_PASSWORD_HASH }]);
  });

  it('usuário sem senha (Google) recebe InvalidCredentials, mesmo com senha vazia', async () => {
    w.addUser({ password: null });

    const result = await sut.execute({ email: 'ana@apex.test', password: '' });

    expect(result.isLeft() && result.value.code).toBe('INVALID_CREDENTIALS');
    expect(w.comparer.calls).toHaveLength(1);
  });

  it('busca o e-mail sem diferenciar maiúsculas nem espaços nas pontas', async () => {
    w.addUser({ email: 'Ana@Apex.test' });

    const result = await sut.execute({ email: '  ANA@apex.TEST ', password: 'Apex@2026!' });

    expect(result.isRight()).toBe(true);
  });
});
