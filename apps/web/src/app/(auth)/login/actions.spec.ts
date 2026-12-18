import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';

const apiFetchMock = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }));
const cookieSet = vi.fn();
vi.mock('next/headers', () => ({ cookies: async () => ({ set: cookieSet }) }));
class RedirectSignal extends Error {
  constructor(readonly to: string) {
    super(`NEXT_REDIRECT:${to}`);
  }
}
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new RedirectSignal(to);
  },
  unstable_rethrow: (error: unknown) => {
    if (error instanceof RedirectSignal) throw error;
  },
}));

import { loginAction } from './actions';

const PASSWORD = 'uma-senha-qualquer';
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
};
const tokens = {
  accessToken: 'at.jwt',
  refreshToken: 'rt-raw',
  user: { id: 'u1', name: 'Ana', email: 'agent@apex.dev', role: 'AGENT' },
};

async function run(fields: Record<string, string>) {
  try {
    return { state: await loginAction({}, form(fields)) };
  } catch (error) {
    if (error instanceof RedirectSignal) return { redirectedTo: error.to };
    throw error;
  }
}

beforeEach(() => {
  apiFetchMock.mockReset();
  cookieSet.mockReset();
  vi.unstubAllEnvs();
});

describe('loginAction: validação', () => {
  it('campos inválidos dão erros por campo com as mensagens do contrato, sem chamar a API', async () => {
    const { state } = await run({ email: 'agent@apex', password: 'curta' });
    expect(state).toEqual({
      fieldErrors: {
        email: 'Informe um e-mail válido.',
        password: 'A senha precisa ter ao menos 8 caracteres.',
      },
      values: { email: 'agent@apex' },
    });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('campos ausentes também viram erros por campo', async () => {
    const { state } = await run({});
    expect(state?.fieldErrors?.email).toBeTruthy();
    expect(state?.fieldErrors?.password).toBeTruthy();
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('nunca devolve a senha no estado', async () => {
    const { state } = await run({ email: 'x', password: PASSWORD });
    expect(JSON.stringify(state)).not.toContain(PASSWORD);
  });
});

describe('loginAction: erros da API', () => {
  it('INVALID_CREDENTIALS vira "E-mail ou senha incorretos." e preserva o e-mail', async () => {
    apiFetchMock.mockRejectedValueOnce(
      new ApiError({ status: 401, code: 'INVALID_CREDENTIALS', message: 'Credenciais inválidas.' }),
    );
    const { state } = await run({ email: 'agent@apex.dev', password: PASSWORD });
    expect(state).toEqual({
      formError: 'E-mail ou senha incorretos.',
      values: { email: 'agent@apex.dev' },
    });
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it('429 mostra a mensagem da API com o tempo de espera', async () => {
    apiFetchMock.mockRejectedValueOnce(
      new ApiError({
        status: 429,
        code: 'RATE_LIMITED',
        message: 'Muitas tentativas. Aguarde um instante e tente novamente.',
        retryAfterSeconds: 42,
      }),
    );
    const { state } = await run({ email: 'agent@apex.dev', password: PASSWORD });
    expect(state?.formError).toBe(
      'Muitas tentativas. Aguarde um instante e tente novamente. Tempo de espera: 42 s.',
    );
  });

  it('429 com espera longa mostra em minutos; sem Retry-After, só a mensagem', async () => {
    const limited = (retryAfterSeconds?: number) =>
      new ApiError({
        status: 429,
        code: 'RATE_LIMITED',
        message: 'Muitas tentativas. Aguarde um instante e tente novamente.',
        ...(retryAfterSeconds !== undefined && { retryAfterSeconds }),
      });
    apiFetchMock.mockRejectedValueOnce(limited(125));
    expect((await run({ email: 'a@b.co', password: PASSWORD })).state?.formError).toBe(
      'Muitas tentativas. Aguarde um instante e tente novamente. Tempo de espera: 3 min.',
    );
    apiFetchMock.mockRejectedValueOnce(limited());
    expect((await run({ email: 'a@b.co', password: PASSWORD })).state?.formError).toBe(
      'Muitas tentativas. Aguarde um instante e tente novamente.',
    );
  });

  it('422 com fields vira erros por campo', async () => {
    apiFetchMock.mockRejectedValueOnce(
      new ApiError({
        status: 422,
        code: 'VALIDATION_ERROR',
        message: 'Dados inválidos.',
        fields: [{ field: 'email', message: 'E-mail recusado pela API.' }],
      }),
    );
    const { state } = await run({ email: 'agent@apex.dev', password: PASSWORD });
    expect(state).toEqual({
      fieldErrors: { email: 'E-mail recusado pela API.' },
      values: { email: 'agent@apex.dev' },
    });
  });

  it('erro de rede mostra a mensagem do cliente de API', async () => {
    apiFetchMock.mockRejectedValueOnce(
      new ApiError({
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'Não foi possível falar com o servidor. Tente novamente.',
      }),
    );
    const { state } = await run({ email: 'agent@apex.dev', password: PASSWORD });
    expect(state?.formError).toBe('Não foi possível falar com o servidor. Tente novamente.');
  });

  it('erro que não é da API sobe', async () => {
    apiFetchMock.mockRejectedValueOnce(new Error('bug'));
    await expect(run({ email: 'agent@apex.dev', password: PASSWORD })).rejects.toThrow('bug');
  });
});

describe('loginAction: sucesso', () => {
  it('chama POST /auth/login, grava apex_at e apex_rt e redireciona para safeNext(next)', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    apiFetchMock.mockResolvedValueOnce(tokens);
    const result = await run({
      email: 'agent@apex.dev',
      password: PASSWORD,
      next: '/reservations/new?slotId=abc',
    });

    expect(apiFetchMock).toHaveBeenCalledWith(
      '/auth/login',
      expect.objectContaining({
        method: 'POST',
        body: { email: 'agent@apex.dev', password: PASSWORD },
      }),
    );
    expect(apiFetchMock.mock.calls[0]![1].accessToken).toBeUndefined();
    expect(cookieSet).toHaveBeenCalledWith('apex_at', 'at.jwt', {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: true,
      maxAge: 900,
    });
    expect(cookieSet).toHaveBeenCalledWith('apex_rt', 'rt-raw', {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: true,
      maxAge: 604_800,
    });
    expect(result).toEqual({ redirectedTo: '/reservations/new?slotId=abc' });
    // A marca de "já tentei reler os cookies" do middleware não sobrevive a um login novo.
    expect(cookieSet).toHaveBeenCalledWith(
      'apex_rr',
      '',
      expect.objectContaining({ maxAge: 0, path: '/', httpOnly: true }),
    );
  });

  it('next ausente ou malicioso vai para /reservations', async () => {
    apiFetchMock.mockResolvedValue(tokens);
    expect(await run({ email: 'agent@apex.dev', password: PASSWORD })).toEqual({
      redirectedTo: '/reservations',
    });
    expect(
      await run({ email: 'agent@apex.dev', password: PASSWORD, next: 'https://evil.com' }),
    ).toEqual({ redirectedTo: '/reservations' });
    expect(await run({ email: 'agent@apex.dev', password: PASSWORD, next: '/\\evil.com' })).toEqual(
      { redirectedTo: '/reservations' },
    );
    // Segmentos de ponto: o parser de URL transformaria em "//evil.com".
    expect(
      await run({ email: 'agent@apex.dev', password: PASSWORD, next: '/..//evil.com' }),
    ).toEqual({ redirectedTo: '/reservations' });
  });
});
