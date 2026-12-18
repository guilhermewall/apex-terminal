import { authTokensResponse, ErrorCode, errorResponseSchema, refreshBody } from '@apex/contracts';
import type { MiddlewareEnv } from './middleware-env';

// Edge-safe: chamado pelo middleware, o único ponto de refresh proativo.

export const REFRESH_TIMEOUT_MS = 5_000;

export type RefreshOutcome =
  | { kind: 'ok'; tokens: { accessToken: string; refreshToken: string } }
  /** Outra aba (ou um prefetch) rotacionou este token há instantes; a família segue viva. */
  | { kind: 'rotated' }
  /** Refresh inválido, expirado, revogado ou reusado fora da janela: a sessão acabou. */
  | { kind: 'invalid' }
  /** Rede, timeout, 5xx, 429 ou resposta inesperada: não dá para saber, então não desloga. */
  | { kind: 'unavailable' };

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/**
 * POST /auth/refresh (público: o refresh token no corpo é a credencial). Nunca loga o token nem a
 * resposta. Um token fora do contrato (ex.: > 256 caracteres) é tratado como inválido sem chamar
 * a API.
 */
export async function requestRefresh({
  fetch: fetchImpl,
  env,
  refreshToken,
  clientIp,
}: {
  fetch: typeof fetch;
  env: MiddlewareEnv;
  refreshToken: string;
  clientIp: string | undefined;
}): Promise<RefreshOutcome> {
  const body = refreshBody.safeParse({ refreshToken });
  if (!body.success) return { kind: 'invalid' };

  const headers: Record<string, string> = {
    'x-apex-bff-secret': env.BFF_SHARED_SECRET,
    'x-request-id': crypto.randomUUID(),
    accept: 'application/json',
    'content-type': 'application/json',
  };
  if (clientIp) headers['x-apex-client-ip'] = clientIp;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS);
  let status: number;
  let text: string;
  try {
    const response = await fetchImpl(new URL('/auth/refresh', new URL(env.API_URL).origin), {
      method: 'POST',
      headers,
      body: JSON.stringify(body.data),
      cache: 'no-store',
      signal: controller.signal,
    });
    status = response.status;
    text = await response.text();
  } catch {
    return { kind: 'unavailable' };
  } finally {
    clearTimeout(timer);
  }

  if (status >= 200 && status < 300) {
    const parsed = authTokensResponse.safeParse(parseJson(text));
    if (!parsed.success) return { kind: 'unavailable' };
    return {
      kind: 'ok',
      tokens: { accessToken: parsed.data.accessToken, refreshToken: parsed.data.refreshToken },
    };
  }

  const error = errorResponseSchema.safeParse(parseJson(text));
  if (error.success && error.data.code === ErrorCode.REFRESH_TOKEN_ROTATED)
    return { kind: 'rotated' };
  if (status === 401 || status === 400 || status === 422) return { kind: 'invalid' };
  return { kind: 'unavailable' };
}
