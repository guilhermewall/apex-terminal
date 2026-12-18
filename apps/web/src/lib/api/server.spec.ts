import { z } from 'zod';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, isApiError } from './errors';
import { privateNoStore, publicCache } from './cache-policy';

const requestHeaders = new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' });
const headersMock = vi.fn(async () => requestHeaders);
vi.mock('next/headers', () => ({ headers: () => headersMock() }));
const rethrowMock = vi.fn();
vi.mock('next/navigation', () => ({ unstable_rethrow: (e: unknown) => rethrowMock(e) }));
vi.mock('@/env', () => ({
  env: { API_URL: 'http://api.test', BFF_SHARED_SECRET: 's'.repeat(32) },
}));

import { apiFetch } from './server';

const schema = z.object({ id: z.string() });
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const envelope = (statusCode: number, code: string, extra: object = {}) =>
  json({ statusCode, code, message: 'Mensagem em pt-BR.', ...extra }, statusCode);

const fetchMock = vi.fn();
const sentHeaders = (call = 0) => new Headers(fetchMock.mock.calls[call]![1].headers);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  headersMock.mockReset();
  headersMock.mockImplementation(async () => requestHeaders);
  rethrowMock.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Roda a chamada e avança os timers até ela resolver, devolvendo o resultado ou o erro. */
async function settle<T>(promise: Promise<T>) {
  const outcome = promise.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
  await vi.advanceTimersByTimeAsync(20_000);
  return outcome;
}

describe('apiFetch: headers', () => {
  it('envia segredo do BFF, IP do cliente e um x-request-id novo a cada chamada', async () => {
    fetchMock.mockImplementation(async () => json({ id: '1' }));
    await apiFetch('/a', { schema });
    await apiFetch('/b', { schema });
    const h = sentHeaders(0);
    expect(fetchMock.mock.calls[0]![0]).toBe('http://api.test/a');
    expect(h.get('x-apex-bff-secret')).toBe('s'.repeat(32));
    expect(h.get('x-apex-client-ip')).toBe('203.0.113.7');
    expect(h.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
    expect(h.get('x-request-id')).not.toBe(sentHeaders(1).get('x-request-id'));
    expect(h.get('authorization')).toBeNull();
    expect(h.get('idempotency-key')).toBeNull();
  });

  it('usa x-real-ip quando não há x-forwarded-for e omite o header sem nenhum dos dois', async () => {
    fetchMock.mockImplementation(async () => json({ id: '1' }));
    headersMock.mockImplementationOnce(async () => new Headers({ 'x-real-ip': '198.51.100.9' }));
    await apiFetch('/a', { schema });
    expect(sentHeaders(0).get('x-apex-client-ip')).toBe('198.51.100.9');
    headersMock.mockImplementationOnce(async () => new Headers());
    await apiFetch('/a', { schema });
    expect(sentHeaders(1).get('x-apex-client-ip')).toBeNull();
  });

  it('segue sem IP fora de um request (headers() lança)', async () => {
    fetchMock.mockImplementation(async () => json({ id: '1' }));
    headersMock.mockRejectedValueOnce(new Error('fora de request'));
    await apiFetch('/a', { schema });
    expect(sentHeaders(0).get('x-apex-client-ip')).toBeNull();
  });

  it('envia Authorization só com token e Idempotency-Key quando recebe', async () => {
    fetchMock.mockImplementation(async () => json({ id: '1' }));
    await apiFetch('/a', {
      method: 'POST',
      body: { x: 1 },
      schema,
      accessToken: 'tok',
      idempotencyKey: 'key-1',
    });
    const [, init] = fetchMock.mock.calls[0]!;
    const h = sentHeaders(0);
    expect(h.get('authorization')).toBe('Bearer tok');
    expect(h.get('idempotency-key')).toBe('key-1');
    expect(h.get('content-type')).toBe('application/json');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"x":1}');
  });

  it('com token, usa cache no-store por padrão', async () => {
    fetchMock.mockImplementation(async () => json({ id: '1' }));
    await apiFetch('/a', { schema, accessToken: 'tok' });
    expect(fetchMock.mock.calls[0]![1].cache).toBe('no-store');
  });
});

describe('apiFetch: cache', () => {
  it('repassa as opções públicas de publicCache sem token', async () => {
    fetchMock.mockImplementation(async () => json({ id: '1' }));
    await apiFetch('/a', { schema, ...publicCache(['resources'], 120) });
    expect(fetchMock.mock.calls[0]![1].next).toEqual({ revalidate: 120, tags: ['resources'] });
  });

  it('aceita privateNoStore com token', async () => {
    fetchMock.mockImplementation(async () => json({ id: '1' }));
    await apiFetch('/a', { schema, accessToken: 'tok', ...privateNoStore() });
    expect(fetchMock.mock.calls[0]![1].cache).toBe('no-store');
  });

  it.each([
    ['next.revalidate', { next: { revalidate: 60 } }],
    ['next.tags', { next: { tags: ['x'] } }],
    ['cache force-cache', { cache: 'force-cache' as const }],
    ['publicCache', publicCache(['x'])],
  ])('lança erro de programação com token e %s', async (_label, cacheOptions) => {
    await expect(apiFetch('/a', { schema, accessToken: 'tok', ...cacheOptions })).rejects.toThrow(
      /cache compartilhado/,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('apiFetch: respostas', () => {
  it('devolve o corpo validado pelo schema', async () => {
    fetchMock.mockImplementation(async () => json({ id: '42', extra: true }));
    expect(await apiFetch('/a', { schema })).toEqual({ id: '42' });
  });

  it('204 sem corpo resolve com schema que aceita undefined', async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 204 }));
    expect(await apiFetch('/a', { method: 'DELETE', schema: z.undefined() })).toBeUndefined();
  });

  it('envelope de erro vira ApiError com status, code, message e fields', async () => {
    const fields = [{ field: 'name', message: 'Obrigatório.' }];
    fetchMock.mockImplementation(async () => envelope(422, 'VALIDATION_ERROR', { fields }));
    const result = await settle(apiFetch('/a', { method: 'POST', body: {}, schema }));
    const error = (result as { error: ApiError }).error;
    expect(isApiError(error)).toBe(true);
    expect(error).toMatchObject({
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'Mensagem em pt-BR.',
      fields,
    });
  });

  it('401 TOKEN_EXPIRED chega intacto e sem retry', async () => {
    fetchMock.mockImplementation(async () => envelope(401, 'TOKEN_EXPIRED'));
    const result = await settle(apiFetch('/a', { schema, accessToken: 'tok' }));
    expect((result as { error: ApiError }).error).toMatchObject({
      status: 401,
      code: 'TOKEN_EXPIRED',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('429 leva o Retry-After (segundos) no ApiError; sem header ou inválido, fica de fora', async () => {
    fetchMock.mockImplementationOnce(async () => {
      const res = envelope(429, 'RATE_LIMITED');
      res.headers.set('retry-after', '42');
      return res;
    });
    const limited = await settle(apiFetch('/a', { method: 'POST', body: {}, schema }));
    expect((limited as { error: ApiError }).error).toMatchObject({
      status: 429,
      code: 'RATE_LIMITED',
      retryAfterSeconds: 42,
    });

    fetchMock.mockImplementationOnce(async () => {
      const res = envelope(429, 'RATE_LIMITED');
      res.headers.set('retry-after', 'amanhã');
      return res;
    });
    const bogus = await settle(apiFetch('/a', { method: 'POST', body: {}, schema }));
    expect((bogus as { error: ApiError }).error.retryAfterSeconds).toBeUndefined();
  });

  it('corpo fora do schema vira INVALID_RESPONSE sem vazar o corpo', async () => {
    fetchMock.mockImplementation(async () => json({ id: 123, segredo: 'cpf-111.222.333-44' }));
    const result = await settle(apiFetch('/a', { schema }));
    const error = (result as { error: ApiError }).error;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe('INVALID_RESPONSE');
    expect(error.status).toBe(200);
    expect(error.message).not.toContain('cpf');
    expect(JSON.stringify(error)).not.toContain('cpf');
  });

  it('erro HTTP sem envelope válido vira INVALID_RESPONSE com o status', async () => {
    fetchMock.mockImplementation(async () => new Response('<html>oops</html>', { status: 400 }));
    const result = await settle(apiFetch('/a', { schema }));
    expect((result as { error: ApiError }).error).toMatchObject({
      status: 400,
      code: 'INVALID_RESPONSE',
    });
  });
});

describe('apiFetch: retry e timeout', () => {
  it('GET repete 2 vezes em 5xx com backoff de 100 e 300 ms, e então sucede', async () => {
    fetchMock
      .mockResolvedValueOnce(envelope(503, 'INTERNAL_ERROR'))
      .mockResolvedValueOnce(envelope(503, 'INTERNAL_ERROR'))
      .mockResolvedValueOnce(json({ id: '1' }));
    const promise = apiFetch('/a', { schema });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(99);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(299);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(await promise).toEqual({ id: '1' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('GET esgotadas as tentativas lança o último erro (3 chamadas no total)', async () => {
    fetchMock.mockImplementation(async () => envelope(500, 'INTERNAL_ERROR'));
    const result = await settle(apiFetch('/a', { schema }));
    expect((result as { error: ApiError }).error).toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('GET repete em erro de rede e vira NETWORK_ERROR ao esgotar', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    const result = await settle(apiFetch('/a', { schema }));
    expect((result as { error: ApiError }).error).toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('nunca repete em 4xx', async () => {
    fetchMock.mockImplementation(async () => envelope(404, 'NOT_FOUND'));
    await settle(apiFetch('/a', { schema }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each(['POST', 'PATCH', 'DELETE'] as const)(
    '%s nunca repete (5xx nem rede)',
    async (method) => {
      fetchMock.mockImplementation(async () => envelope(503, 'INTERNAL_ERROR'));
      await settle(apiFetch('/a', { method, schema }));
      expect(fetchMock).toHaveBeenCalledTimes(1);
      fetchMock.mockReset();
      fetchMock.mockRejectedValue(new TypeError('fetch failed'));
      await settle(apiFetch('/a', { method, schema }));
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it('aborta a tentativa após 8 s e conta como erro de rede', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );
    const outcome = apiFetch('/a', { method: 'POST', body: {}, schema }).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(7_999);
    expect(fetchMock.mock.calls[0]![1].signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock.mock.calls[0]![1].signal.aborted).toBe(true);
    expect(await outcome).toMatchObject({ code: 'NETWORK_ERROR' });
  });
});

describe('apiFetch: timeout próprio', () => {
  it('timeoutMs encurta o limite da tentativa (ex.: o ticket do tempo real, 3 s)', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );
    const outcome = apiFetch('/a', { method: 'POST', schema, timeoutMs: 3_000 }).catch(
      (e: unknown) => e,
    );
    await vi.advanceTimersByTimeAsync(2_999);
    expect(fetchMock.mock.calls[0]![1].signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock.mock.calls[0]![1].signal.aborted).toBe(true);
    expect(await outcome).toMatchObject({ code: 'NETWORK_ERROR' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('apiFetch: cache compartilhado', () => {
  it('duas chamadas publicCache enviam headers idênticos e não chamam headers()', async () => {
    fetchMock.mockImplementation(async () => json({ id: '1' }));
    await apiFetch('/a', { schema, ...publicCache(['t']) });
    await apiFetch('/a', { schema, ...publicCache(['t']) });
    expect([...sentHeaders(0)]).toEqual([...sentHeaders(1)]);
    expect(sentHeaders(0).get('x-request-id')).toBeNull();
    expect(sentHeaders(0).get('x-apex-client-ip')).toBeNull();
    expect(sentHeaders(0).get('x-apex-bff-secret')).toBe('s'.repeat(32));
    expect(headersMock).not.toHaveBeenCalled();
  });

  it('chamadas sem cache compartilhado seguem enviando x-request-id e IP', async () => {
    fetchMock.mockImplementation(async () => json({ id: '1' }));
    await apiFetch('/a', { schema });
    expect(sentHeaders(0).get('x-request-id')).not.toBeNull();
    expect(sentHeaders(0).get('x-apex-client-ip')).toBe('203.0.113.7');
  });
});

describe('apiFetch: caminho', () => {
  it.each(['@evil.com/x', '//evil', 'https://evil', '.evil.com', '/\\evil.com', 'a'])(
    'rejeita %s sem chamar fetch',
    async (path) => {
      await expect(apiFetch(path, { schema })).rejects.toThrow(/caminho/);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('aceita caminho com query', async () => {
    fetchMock.mockImplementation(async () => json({ id: '1' }));
    await apiFetch('/a?x=1', { schema });
    expect(fetchMock.mock.calls[0]![0]).toBe('http://api.test/a?x=1');
  });
});

describe('apiFetch: erros internos do Next e IP', () => {
  it('prefere x-real-ip ao x-forwarded-for', async () => {
    fetchMock.mockImplementation(async () => json({ id: '1' }));
    headersMock.mockImplementationOnce(
      async () => new Headers({ 'x-forwarded-for': '1.1.1.1', 'x-real-ip': '198.51.100.9' }),
    );
    await apiFetch('/a', { schema });
    expect(sentHeaders(0).get('x-apex-client-ip')).toBe('198.51.100.9');
  });

  it('não engole erro interno do Next vindo de headers()', async () => {
    const internal = new Error('DynamicServerError');
    headersMock.mockRejectedValueOnce(internal);
    rethrowMock.mockImplementation((e) => {
      throw e;
    });
    await expect(apiFetch('/a', { schema })).rejects.toBe(internal);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('não engole nem repete erro interno do Next vindo do fetch', async () => {
    const internal = new Error('NEXT_REDIRECT');
    fetchMock.mockRejectedValue(internal);
    rethrowMock.mockImplementation((e) => {
      throw e;
    });
    const result = await settle(apiFetch('/a', { schema }));
    expect((result as { error: unknown }).error).toBe(internal);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('apiFetch: timeout cobre o corpo', () => {
  it('aborta quando o corpo nunca termina de chegar', async () => {
    const body = new ReadableStream({ start() {} });
    fetchMock.mockImplementation(async (_u: string, init: RequestInit) => {
      const res = new Response(body, { status: 200 });
      init.signal?.addEventListener('abort', () => {
        /* o stream pendente é cancelado pelo leitor */
      });
      return res;
    });
    const outcome = apiFetch('/a', { method: 'POST', body: {}, schema }).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(8_001);
    expect(await outcome).toMatchObject({ code: 'NETWORK_ERROR' });
  });

  it('GET com 502 HTML repete e termina INVALID_RESPONSE com status 502', async () => {
    fetchMock.mockImplementation(
      async () => new Response('<html>Bad Gateway</html>', { status: 502 }),
    );
    const result = await settle(apiFetch('/a', { schema }));
    expect((result as { error: ApiError }).error).toMatchObject({
      status: 502,
      code: 'INVALID_RESPONSE',
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
