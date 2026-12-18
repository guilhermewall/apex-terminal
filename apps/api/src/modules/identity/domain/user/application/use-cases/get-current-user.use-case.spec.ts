import { describe, expect, it } from 'vitest';
import { makeIdentityWorld } from '@test/support/identity-world';
import { GetCurrentUserUseCase } from './get-current-user.use-case';

describe('GetCurrentUserUseCase', () => {
  it('devolve o perfil público, sem hash de senha', async () => {
    const w = makeIdentityWorld();
    const user = w.addUser({ role: 'ADMIN' });

    const result = await new GetCurrentUserUseCase(w.users).execute({ userId: user.id.toString() });

    expect(result.isRight() && result.value).toEqual({
      id: user.id.toString(),
      name: 'Ana Souza',
      email: 'ana@apex.test',
      role: 'ADMIN',
    });
  });

  it('usuário inexistente é UNAUTHENTICATED', async () => {
    const w = makeIdentityWorld();

    const result = await new GetCurrentUserUseCase(w.users).execute({ userId: 'nao-existe' });

    expect(result.isLeft() && result.value.code).toBe('UNAUTHENTICATED');
  });
});
