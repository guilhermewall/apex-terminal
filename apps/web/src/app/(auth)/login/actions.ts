'use server';

import { authTokensResponse, ErrorCode, loginBody } from '@apex/contracts';
import { cookies } from 'next/headers';
import { redirect, unstable_rethrow } from 'next/navigation';
import { type ApiError, isApiError } from '@/lib/api/errors';
import { privateNoStore } from '@/lib/api/cache-policy';
import { apiFetch } from '@/lib/api/server';
import { safeNext } from '@/lib/auth/safe-next';
import { clearedRotationRetryCookie, sessionCookies } from '@/lib/auth/session-cookies';

type LoginField = 'email' | 'password';

/** Estado do formulário de login. Nunca carrega a senha. */
export type LoginState = {
  fieldErrors?: Partial<Record<LoginField, string>>;
  formError?: string;
  values?: { email: string };
};

const INVALID_CREDENTIALS_MESSAGE = 'E-mail ou senha incorretos.';

function formatWait(seconds: number): string {
  return seconds < 60 ? `${seconds} s` : `${Math.ceil(seconds / 60)} min`;
}

function fromApiError(error: ApiError, values: LoginState['values']): LoginState {
  if (error.code === ErrorCode.INVALID_CREDENTIALS) {
    return { formError: INVALID_CREDENTIALS_MESSAGE, values };
  }
  if (error.code === ErrorCode.RATE_LIMITED) {
    const wait =
      error.retryAfterSeconds !== undefined
        ? ` Tempo de espera: ${formatWait(error.retryAfterSeconds)}.`
        : '';
    return { formError: `${error.message}${wait}`, values };
  }
  const fieldErrors: LoginState['fieldErrors'] = {};
  for (const { field, message } of error.fields ?? []) {
    if ((field === 'email' || field === 'password') && !fieldErrors[field]) {
      fieldErrors[field] = message;
    }
  }
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values };
  return { formError: error.message, values };
}

/**
 * Login (Server Action): valida com `loginBody`, chama POST /auth/login, grava `apex_at` e
 * `apex_rt` (httpOnly) e redireciona para `safeNext(next)`. Os tokens só existem aqui e no
 * cookie: nada volta para o navegador no estado da action.
 */
export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const rawEmail = formData.get('email');
  const rawPassword = formData.get('password');
  const rawNext = formData.get('next');
  const email = typeof rawEmail === 'string' ? rawEmail.trim() : '';
  const values = { email };

  const parsed = loginBody.safeParse({
    email,
    password: typeof rawPassword === 'string' ? rawPassword : undefined,
  });
  if (!parsed.success) {
    const fieldErrors: LoginState['fieldErrors'] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if ((field === 'email' || field === 'password') && !fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    return { fieldErrors, values };
  }

  let tokens: { accessToken: string; refreshToken: string };
  try {
    tokens = await apiFetch('/auth/login', {
      method: 'POST',
      body: parsed.data,
      schema: authTokensResponse,
      ...privateNoStore(),
    });
  } catch (error) {
    unstable_rethrow(error);
    if (!isApiError(error)) throw error;
    return fromApiError(error, values);
  }

  const jar = await cookies();
  for (const cookie of [...sessionCookies(tokens), clearedRotationRetryCookie()]) {
    jar.set(cookie.name, cookie.value, cookie.options);
  }
  redirect(safeNext(typeof rawNext === 'string' ? rawNext : null));
}
