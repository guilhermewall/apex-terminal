import 'server-only';
import { errorResponseSchema } from '@apex/contracts';
import { headers } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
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
  /** Limite de cada tentativa, em ms (padrão 8 s). Quem tem o próprio backoff pede menos. */
  timeoutMs?: number;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * IP do cliente para o rate limit da API. `x-real-ip` vem primeiro: a plataforma o define. A 1ª
 * entrada de `x-forwarded-for` é controlada pelo cliente, a menos que a plataforma sobrescreva o
 * header (a Vercel sobrescreve). Se não sobrescrever, o cliente escolhe o próprio bucket de
 * rate limit; por isso o deploy deve garantir que um dos dois headers seja confiável.
 */
async function clientIp(): Promise<string | undefined> {
  try {
    const h = await headers();
    const real = h.get('x-real-ip')?.trim();
    return real || h.get('x-forwarded-for')?.split(',')[0]?.trim() || undefined;
  } catch (error) {
    unstable_rethrow(error); // DynamicServerError, redirect etc. do Next não podem ser engolidos
    return undefined; // fora de um request (build, script): a API só não recebe o IP
  }
}

type RawResponse = { status: number; ok: boolean; text: string; retryAfter: string | null };

/**
 * Uma tentativa, com timeout (8 s por padrão) via AbortController cobrindo a leitura do corpo também (um
 * servidor que manda os headers e trava o corpo não pode pendurar a página). Falha de
 * rede/timeout vira NETWORK_ERROR.
 */
async function attempt(url: string, init: RequestInit, timeoutMs: number): Promise<RawResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const text = await new Promise<string>((resolve, reject) => {
      controller.signal.addEventListener('abort', () => reject(new Error('timeout')));
      response.text().then(resolve, reject);
    });
    return {
      status: response.status,
      ok: response.ok,
      text,
      retryAfter: response.headers.get('retry-after'),
    };
  } catch (error) {
    unstable_rethrow(error);
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Não foi possível falar com o servidor. Tente novamente.',
    });
  } finally {
    clearTimeout(timer);
  }
}

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

function toApiError(response: RawResponse): ApiError {
  const parsed = errorResponseSchema.safeParse(parseJson(response.text));
  if (!parsed.success) {
    return new ApiError({
      status: response.status,
      code: 'INVALID_RESPONSE',
      message: 'O servidor respondeu de um jeito inesperado.',
    });
  }
  const { code, message, fields } = parsed.data;
  // Só a forma em segundos (a que a API manda); a forma em data HTTP é ignorada.
  const retryAfter = response.retryAfter?.trim();
  const retryAfterSeconds = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : undefined;
  return new ApiError({
    status: response.status,
    code,
    message,
    ...(fields && { fields }),
    ...(retryAfterSeconds !== undefined && { retryAfterSeconds }),
  });
}

/**
 * Cliente de API do servidor (BFF → API). Nunca roda no navegador: injeta o segredo do BFF, o IP
 * do cliente, `x-request-id` e o Bearer. Só GET repete (2x, em erro de rede ou 5xx); mutações
 * nunca, porque repetir um POST sem garantia pode duplicar efeito. A resposta passa pelo schema.
 * Dado com token nunca vai ao Data Cache compartilhado do Next.
 */
export async function apiFetch<T>(path: string, options: ApiFetchOptions<T>): Promise<T> {
  const {
    method = 'GET',
    body,
    schema,
    accessToken,
    idempotencyKey,
    timeoutMs = TIMEOUT_MS,
  } = options;

  if (accessToken && usesSharedCache(options)) {
    throw new Error(
      'apiFetch: chamada com accessToken não pode usar cache compartilhado (next.revalidate, next.tags ou cache "force-cache"). Use privateNoStore().',
    );
  }

  if (!path.startsWith('/') || path.startsWith('//')) {
    throw new Error('apiFetch: o caminho deve começar com "/" e não com "//".');
  }
  const apiOrigin = new URL(env.API_URL).origin;
  const target = new URL(path, apiOrigin);
  if (target.origin !== apiOrigin) {
    throw new Error('apiFetch: o caminho resolve para fora da origem da API (caminho inválido).');
  }

  const requestHeaders: Record<string, string> = {
    'x-apex-bff-secret': env.BFF_SHARED_SECRET,
    accept: 'application/json',
  };
  // O Data Cache do Next inclui TODOS os headers da request na chave. Com cache compartilhado,
  // `x-request-id` (aleatório) e `x-apex-client-ip` (por visitante) nunca dariam hit, e ler
  // `headers()` tornaria a rota dinâmica. Então esses dois só vão em chamadas sem cache.
  if (!usesSharedCache(options)) {
    requestHeaders['x-request-id'] = crypto.randomUUID();
    const ip = await clientIp();
    if (ip) requestHeaders['x-apex-client-ip'] = ip;
  }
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

  const url = target.href;
  const maxAttempts = method === 'GET' ? RETRY_DELAYS_MS.length + 1 : 1;

  for (let n = 1; ; n++) {
    let failure: ApiError;
    try {
      const response = await attempt(url, init, timeoutMs);
      if (response.ok) {
        const parsed = schema.safeParse(
          response.status === 204 || response.text === '' ? undefined : parseJson(response.text),
        );
        if (parsed.success) return parsed.data;
        throw new ApiError({
          status: response.status,
          code: 'INVALID_RESPONSE',
          message: 'O servidor respondeu de um jeito inesperado.',
        });
      }
      failure = toApiError(response);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      failure = error;
    }

    const retryable = failure.code === 'NETWORK_ERROR' || failure.status >= 500;
    if (!retryable || n >= maxAttempts) throw failure;
    await sleep(RETRY_DELAYS_MS[n - 1]!);
  }
}
