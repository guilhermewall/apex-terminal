import 'server-only';
import { errorResponseSchema } from '@apex/contracts';
import { headers } from 'next/headers';
import type { ZodType } from 'zod';
import { env } from '@/env';
import { type FetchCacheOptions, usesSharedCache } from './cache-policy';
import { ApiError } from './errors';

const TIMEOUT_MS = 8_000;
/** Espera antes da 2ª e da 3ª tentativa de um GET. */
const RETRY_DELAYS_MS = [100, 300];

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export type ApiFetchOptions<T> = FetchCacheOptions & {
  method?: Method;
  body?: unknown;
  schema: ZodType<T>;
  accessToken?: string | null;
  idempotencyKey?: string;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function clientIp(): Promise<string | undefined> {
  try {
    const h = await headers();
    const forwarded = h.get('x-forwarded-for')?.split(',')[0]?.trim();
    return forwarded || h.get('x-real-ip')?.trim() || undefined;
  } catch {
    return undefined; // fora de um request (build, script): a API só não recebe o IP
  }
}

/** Uma tentativa, com timeout de 8 s via AbortController. Falha de rede/timeout vira NETWORK_ERROR. */
async function attempt(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch {
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Não foi possível falar com o servidor. Tente novamente.',
    });
  } finally {
    clearTimeout(timer);
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const parsed = errorResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    return new ApiError({
      status: response.status,
      code: 'INVALID_RESPONSE',
      message: 'O servidor respondeu de um jeito inesperado.',
    });
  }
  const { code, message, fields } = parsed.data;
  return new ApiError({ status: response.status, code, message, ...(fields && { fields }) });
}

/**
 * Cliente de API do servidor (BFF → API). Nunca roda no navegador: injeta o segredo do BFF, o IP
 * do cliente, `x-request-id` e o Bearer. Só GET repete (2x, em erro de rede ou 5xx); mutações
 * nunca, porque repetir um POST sem garantia pode duplicar efeito. A resposta passa pelo schema.
 * Dado com token nunca vai ao Data Cache compartilhado do Next.
 */
export async function apiFetch<T>(path: string, options: ApiFetchOptions<T>): Promise<T> {
  const { method = 'GET', body, schema, accessToken, idempotencyKey } = options;

  if (accessToken && usesSharedCache(options)) {
    throw new Error(
      'apiFetch: chamada com accessToken não pode usar cache compartilhado (next.revalidate, next.tags ou cache "force-cache"). Use privateNoStore().',
    );
  }

  const requestHeaders: Record<string, string> = {
    'x-apex-bff-secret': env.BFF_SHARED_SECRET,
    'x-request-id': crypto.randomUUID(),
    accept: 'application/json',
  };
  const ip = await clientIp();
  if (ip) requestHeaders['x-apex-client-ip'] = ip;
  if (accessToken) requestHeaders.authorization = `Bearer ${accessToken}`;
  if (idempotencyKey) requestHeaders['idempotency-key'] = idempotencyKey;
  if (body !== undefined) requestHeaders['content-type'] = 'application/json';

  const init: RequestInit & { next?: FetchCacheOptions['next'] } = {
    method,
    headers: requestHeaders,
    ...(body !== undefined && { body: JSON.stringify(body) }),
    ...(options.cache && { cache: options.cache }),
    ...(options.next && { next: options.next }),
    ...(accessToken && !options.cache && { cache: 'no-store' as const }),
  };

  const url = `${env.API_URL}${path}`;
  const maxAttempts = method === 'GET' ? RETRY_DELAYS_MS.length + 1 : 1;

  for (let n = 1; ; n++) {
    let failure: ApiError;
    try {
      const response = await attempt(url, init);
      if (response.ok) {
        const parsed = schema.safeParse(
          response.status === 204 ? undefined : await response.json().catch(() => undefined),
        );
        if (parsed.success) return parsed.data;
        throw new ApiError({
          status: response.status,
          code: 'INVALID_RESPONSE',
          message: 'O servidor respondeu de um jeito inesperado.',
        });
      }
      failure = await toApiError(response);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      failure = error;
    }

    const retryable = failure.code === 'NETWORK_ERROR' || failure.status >= 500;
    if (!retryable || n >= maxAttempts) throw failure;
    await sleep(RETRY_DELAYS_MS[n - 1]!);
  }
}
