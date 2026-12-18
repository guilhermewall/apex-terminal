import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RefreshToken } from '@/modules/identity/domain/user/enterprise/entities/refresh-token';
import { InMemoryRefreshTokensRepository } from '@test/in-memory/in-memory-refresh-tokens.repository';
import { FakeEncrypter } from '@test/fakes/fake-encrypter';
import { makeIdentityWorld } from '@test/support/identity-world';
import { AuthenticateUserUseCase } from './authenticate-user.use-case';
import { RefreshSessionUseCase } from './refresh-session.use-case';

const GRACE_MS = 10_000;

describe('RefreshSessionUseCase', () => {
  let w: ReturnType<typeof makeIdentityWorld>;
  let sut: RefreshSessionUseCase;
  let login: string;

  beforeEach(async () => {
    w = makeIdentityWorld();
    sut = new RefreshSessionUseCase(
      w.users,
      w.refreshTokens,
      w.encrypter,
      w.tokenGenerator,
      w.tokenHasher,
      w.transactions,
      w.dates,
      w.options,
    );
    w.addUser({ role: 'VIEWER' });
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
    login = session.value.refreshToken; // raw-1
  });

  it('rotaciona: emite novo par, na mesma família, e marca o antigo como rotacionado', async () => {
    w.dates.advance(60_000);

    const result = await sut.execute({ refreshToken: login });

    expect(result.isRight()).toBe(true);
    if (!result.isRight()) return;
    expect(result.value.refreshToken).toBe('raw-2');
    expect(FakeEncrypter.decode(result.value.accessToken)).toEqual({
      payload: { sub: result.value.user.id, role: 'VIEWER', name: 'Ana Souza' },
      expiresInSeconds: 900,
    });
    const [old, next] = w.refreshTokens.items;
    expect(next!.familyId).toBe(old!.familyId);
    expect(next!.tokenHash).toBe('sha:raw-2');
    expect(next!.expiresAt).toEqual(new Date('2026-12-24T12:01:00.000Z'));
    expect(old!.rotatedAt).toEqual(new Date('2026-12-17T12:01:00.000Z'));
    expect(old!.replacedById).toBe(next!.id.toString());
    expect(old!.revokedAt).toBeNull();
  });

  it('o token novo também rotaciona (cadeia)', async () => {
    const first = await sut.execute({ refreshToken: login });
    if (!first.isRight()) throw new Error('refresh falhou');

    const second = await sut.execute({ refreshToken: first.value.refreshToken });

    expect(second.isRight()).toBe(true);
    expect(new Set(w.refreshTokens.items.map((t) => t.familyId)).size).toBe(1);
  });

  it('token desconhecido é inválido', async () => {
    const result = await sut.execute({ refreshToken: 'nunca-emitido' });

    expect(result.isLeft() && result.value.code).toBe('INVALID_REFRESH_TOKEN');
    expect(result.isLeft() && result.value.message).toBe('Sessão inválida. Faça login novamente.');
  });

  it('expirado exatamente em expiresAt já é inválido; 1 ms antes ainda vale', async () => {
    w.dates.set(new Date('2026-12-24T11:59:59.999Z'));
    expect((await sut.execute({ refreshToken: login })).isRight()).toBe(true);

    // novo token expira em 2026-12-31T11:59:59.999Z; o do login, em 2026-12-24T12:00:00.000Z
    w.dates.set(new Date('2026-12-24T12:00:00.000Z'));
    const expired = await sut.execute({ refreshToken: 'raw-1' });
    expect(expired.isLeft() && expired.value.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('refresh expirado é inválido', async () => {
    w.dates.advance(8 * 86_400_000);

    const result = await sut.execute({ refreshToken: login });

    expect(result.isLeft() && result.value.code).toBe('INVALID_REFRESH_TOKEN');
    expect(w.refreshTokens.items).toHaveLength(1);
  });

  it('token revogado é inválido e não gera token novo', async () => {
    await w.refreshTokens.revokeFamily(w.refreshTokens.items[0]!.familyId, w.dates.now());

    const result = await sut.execute({ refreshToken: login });

    expect(result.isLeft() && result.value.code).toBe('INVALID_REFRESH_TOKEN');
    expect(w.refreshTokens.items).toHaveLength(1);
  });

  it('usuário apagado: inválido, sem rotacionar, e a família é revogada', async () => {
    w.users.items = [];

    const result = await sut.execute({ refreshToken: login });

    expect(result.isLeft() && result.value.code).toBe('INVALID_REFRESH_TOKEN');
    expect(w.refreshTokens.items).toHaveLength(1);
    expect(w.refreshTokens.items[0]!.rotatedAt).toBeNull();
    expect(
      w.refreshTokens.items.every((t) => t.revokedAt?.getTime() === w.dates.now().getTime()),
    ).toBe(true);
  });

  it('carrega o usuário uma única vez por refresh', async () => {
    const spy = vi.spyOn(w.users, 'findById');

    await sut.execute({ refreshToken: login });

    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('corrida: se outra aba rotaciona entre a leitura e a rotação, responde ROTATED e não cria filho', async () => {
    class RacingRepo extends InMemoryRefreshTokensRepository {
      override async findByTokenHash(hash: string): Promise<RefreshToken | null> {
        const found = await super.findByTokenHash(hash);
        // A "outra aba" vence a corrida logo depois da nossa leitura.
        const stored = this.items.find((t) => t.tokenHash === hash);
        if (stored && !stored.rotatedAt) stored.markRotated(w.dates.now(), 'filho-da-outra-aba');
        return found;
      }
    }
    const racing = new RacingRepo();
    racing.items = w.refreshTokens.items;
    const racer = new RefreshSessionUseCase(
      w.users,
      racing,
      w.encrypter,
      w.tokenGenerator,
      w.tokenHasher,
      w.transactions,
      w.dates,
      w.options,
    );

    const result = await racer.execute({ refreshToken: login });

    expect(result.isLeft() && result.value.code).toBe('REFRESH_TOKEN_ROTATED');
    expect(racing.items).toHaveLength(1);
    expect(racing.items[0]!.replacedById).toBe('filho-da-outra-aba');
  });

  describe('reuso de token já rotacionado', () => {
    let fresh: string;

    beforeEach(async () => {
      const rotated = await sut.execute({ refreshToken: login });
      if (!rotated.isRight()) throw new Error('refresh falhou');
      fresh = rotated.value.refreshToken;
    });

    it('exatamente no limite da tolerância: REFRESH_TOKEN_ROTATED, nada revogado, token novo segue válido', async () => {
      w.dates.advance(GRACE_MS);

      const reuse = await sut.execute({ refreshToken: login });

      expect(reuse.isLeft() && reuse.value.code).toBe('REFRESH_TOKEN_ROTATED');
      expect(reuse.isLeft() && reuse.value.message).toBe(
        'Sessão atualizada em outra aba. Tente novamente.',
      );
      expect(w.refreshTokens.items.every((t) => t.revokedAt === null)).toBe(true);
      expect((await sut.execute({ refreshToken: fresh })).isRight()).toBe(true);
    });

    it('1 ms além da tolerância: revoga a família inteira e o token novo também falha', async () => {
      w.dates.advance(GRACE_MS + 1);

      const reuse = await sut.execute({ refreshToken: login });

      expect(reuse.isLeft() && reuse.value.code).toBe('INVALID_REFRESH_TOKEN');
      expect(w.refreshTokens.items).toHaveLength(2);
      for (const token of w.refreshTokens.items) {
        expect(token.revokedAt).toEqual(w.dates.now());
      }
      const afterwards = await sut.execute({ refreshToken: fresh });
      expect(afterwards.isLeft() && afterwards.value.code).toBe('INVALID_REFRESH_TOKEN');
    });

    it('o token antigo não serve mais depois da tolerância, mesmo sem revogação prévia', async () => {
      w.dates.advance(60_000);

      const result = await sut.execute({ refreshToken: login });

      expect(result.isLeft() && result.value.code).toBe('INVALID_REFRESH_TOKEN');
    });

    it('a revogação da família não atinge outras famílias do mesmo usuário', async () => {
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
      const other = await auth.execute({ email: 'ana@apex.test', password: 'Apex@2026!' });
      if (!other.isRight()) throw new Error('login falhou');
      w.dates.advance(GRACE_MS + 1);

      await sut.execute({ refreshToken: login });

      expect((await sut.execute({ refreshToken: other.value.refreshToken })).isRight()).toBe(true);
    });
  });
});
