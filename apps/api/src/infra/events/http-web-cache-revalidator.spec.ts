import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpWebCacheRevalidator } from './http-web-cache-revalidator';

const WEB_URL = 'http://web.test';
const SECRET = 'segredo-de-revalidacao-16';

function okFetch() {
  return vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
}

describe('HttpWebCacheRevalidator', () => {
  describe('agrupamento (timers falsos)', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('4 chamadas em 250 ms viram uma só requisição, com header e corpo exatos', async () => {
      const fetchFn = okFetch();
      const sut = new HttpWebCacheRevalidator({ webUrl: WEB_URL, secret: SECRET, fetch: fetchFn });

      const calls = [
        sut.revalidate(['slots']),
        sut.revalidate(['slots']),
        sut.revalidate(['resources']),
        sut.revalidate(['slots']),
      ];
      await vi.advanceTimersByTimeAsync(249);
      expect(fetchFn).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      await Promise.all(calls);

      expect(fetchFn).toHaveBeenCalledTimes(1);
      const [url, init] = fetchFn.mock.calls[0]!;
      expect(url).toBe('http://web.test/api/revalidate');
      expect(init?.method).toBe('POST');
      expect(init?.headers).toEqual({
        'content-type': 'application/json',
        'x-apex-revalidate-secret': SECRET,
      });
      expect(JSON.parse(init?.body as string)).toEqual({ tags: ['slots', 'resources'] });
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    });

    it('uma chamada depois da janela abre uma nova requisição', async () => {
      const fetchFn = okFetch();
      const sut = new HttpWebCacheRevalidator({ webUrl: WEB_URL, secret: SECRET, fetch: fetchFn });

      const first = sut.revalidate(['slots']);
      await vi.advanceTimersByTimeAsync(250);
      await first;
      const second = sut.revalidate(['slots']);
      await vi.advanceTimersByTimeAsync(250);
      await second;

      expect(fetchFn).toHaveBeenCalledTimes(2);
    });

    it('WEB_URL com barra no fim não duplica a barra', async () => {
      const fetchFn = okFetch();
      const sut = new HttpWebCacheRevalidator({
        webUrl: `${WEB_URL}/`,
        secret: SECRET,
        fetch: fetchFn,
      });

      const call = sut.revalidate(['slots']);
      await vi.advanceTimersByTimeAsync(250);
      await call;

      expect(fetchFn.mock.calls[0]![0]).toBe('http://web.test/api/revalidate');
    });

    it('resposta fora de 2xx rejeita todos do grupo com um erro que leva o status', async () => {
      const fetchFn = vi.fn<typeof fetch>(async () => new Response('nope', { status: 401 }));
      const sut = new HttpWebCacheRevalidator({ webUrl: WEB_URL, secret: SECRET, fetch: fetchFn });

      const a = sut.revalidate(['slots']);
      const b = sut.revalidate(['slots']);
      const settled = Promise.allSettled([a, b]);
      await vi.advanceTimersByTimeAsync(250);
      const results = await settled;

      for (const r of results) {
        expect(r.status).toBe('rejected');
        expect((r as PromiseRejectedResult).reason).toMatchObject({
          name: 'WebCacheRevalidationError',
          code: 'HTTP_STATUS',
          status: 401,
        });
      }
    });
  });

  it('timeout de 3 s por padrão: a requisição usa AbortSignal.timeout(3000)', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const fetchFn = okFetch();
    const sut = new HttpWebCacheRevalidator({
      webUrl: WEB_URL,
      secret: SECRET,
      fetch: fetchFn,
      batchWindowMs: 0,
    });

    await sut.revalidate(['slots']);

    expect(timeout).toHaveBeenCalledWith(3_000);
    timeout.mockRestore();
  });

  it('timeout vira erro (WebCacheRevalidationError, sem status)', async () => {
    // fetch que só termina quando o sinal aborta, como o fetch real faz.
    const fetchFn = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );
    const sut = new HttpWebCacheRevalidator({
      webUrl: WEB_URL,
      secret: SECRET,
      fetch: fetchFn,
      batchWindowMs: 0,
      timeoutMs: 20,
    });

    const error = await sut.revalidate(['slots']).catch((e: unknown) => e);

    expect(error).toMatchObject({
      name: 'WebCacheRevalidationError',
      code: 'TIMEOUT',
      status: undefined,
    });
    expect((error as Error).message).toMatch(/tempo esgotado/);
  });

  it('falha de rede vira erro com code NETWORK (sem status)', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => {
      throw new TypeError('fetch failed');
    });
    const sut = new HttpWebCacheRevalidator({
      webUrl: WEB_URL,
      secret: SECRET,
      fetch: fetchFn,
      batchWindowMs: 0,
    });

    const error = await sut.revalidate(['slots']).catch((e: unknown) => e);

    expect(error).toMatchObject({
      name: 'WebCacheRevalidationError',
      code: 'NETWORK',
      status: undefined,
    });
  });
});
