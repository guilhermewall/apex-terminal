import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeEventSource } from '../../../test/fake-event-source';
import { backoffDelay, TICKET_PATH, useLiveConnection } from './use-live-connection';

/*
 * Conexão do tempo real: pede o ticket à rota do BFF, abre o EventSource na
 * API e reconecta com backoff (1, 2, 4, 8, 16, 30 s, ±20%). Timers falsos e EventSource falso.
 */
const SLOT = '7d0c1f7e-4c2a-4b8e-9a51-2f0d3c4b5a61';
const RESV = 'c0000000-0000-4000-8000-000000000001';
const EVENT = {
  type: 'reservation.confirmed',
  slotId: SLOT,
  reservationId: RESV,
  occurredAt: '2026-12-18T12:00:00.000Z',
} as const;
const STREAM = 'http://api.test/events/stream?ticket=t';

const fetchMock = vi.fn<typeof fetch>();
const ticketOk = () => Response.json({ ok: true, streamUrl: STREAM });
const ticketDown = () => Response.json({ ok: false }, { status: 503 });

/** Deixa as promessas (fetch, json) andarem sem avançar o relógio. */
const flush = () => act(() => vi.advanceTimersByTimeAsync(0));
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function setup() {
  const onEvent = vi.fn();
  const hook = renderHook(() => useLiveConnection(onEvent));
  return { onEvent, hook, state: () => hook.result.current };
}

function setVisibility(value: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.5); // jitter zero: os atrasos são os da tabela
  FakeEventSource.reset();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ticketOk());
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('EventSource', FakeEventSource);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  setVisibility('visible');
});

describe('backoffDelay', () => {
  it('segue a tabela 1, 2, 4, 8, 16, 30 s e fica no teto de 30 s', () => {
    const half = () => 0.5;
    expect([0, 1, 2, 3, 4, 5, 6, 9].map((n) => backoffDelay(n, half))).toEqual([
      1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000,
    ]);
  });

  it('o jitter fica dentro de ±20%', () => {
    expect(backoffDelay(0, () => 0)).toBe(800);
    expect(backoffDelay(0, () => 0.999_999)).toBeLessThanOrEqual(1200);
    expect(backoffDelay(0, () => 0.999_999)).toBeGreaterThan(1190);
    expect(backoffDelay(5, () => 0)).toBe(24000);
    expect(backoffDelay(5, () => 0.999_999)).toBeLessThanOrEqual(36000);
  });
});

describe('useLiveConnection', () => {
  it('connecting → pede o ticket (POST mesma origem) → abre o EventSource → live no open', async () => {
    const { state } = setup();
    expect(state()).toBe('connecting');

    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(TICKET_PATH);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    expect(FakeEventSource.last.url).toBe(STREAM);
    expect(state()).toBe('connecting');

    act(() => FakeEventSource.last.emitOpen());
    expect(state()).toBe('live');
  });

  it('entrega os eventos válidos e ignora os que não seguem o contrato', async () => {
    const { onEvent } = setup();
    await flush();
    act(() => FakeEventSource.last.emitOpen());

    act(() => FakeEventSource.last.emitMessage(EVENT));
    act(() => FakeEventSource.last.emitMessage('não é json'));
    act(() => FakeEventSource.last.emitMessage({ type: 'outra.coisa', slotId: SLOT }));

    expect(onEvent.mock.calls).toEqual([[EVENT]]);
  });

  it('error do EventSource: fecha (sem a reconexão nativa) e reconecta com ticket novo depois de 1 s', async () => {
    const { state } = setup();
    await flush();
    act(() => FakeEventSource.last.emitOpen());

    act(() => FakeEventSource.last.emitError());
    expect(state()).toBe('reconnecting');
    expect(FakeEventSource.openCount).toBe(0);

    await advance(999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(FakeEventSource.instances).toHaveLength(2);
  });

  it('API fora do ar: backoff 1, 2, 4, 8, 16, 30, 30 s, sem rajada de pedidos de ticket', async () => {
    fetchMock.mockImplementation(async () => {
      throw new TypeError('fetch failed');
    });
    const { state } = setup();
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(state()).toBe('reconnecting');

    for (const [i, delay] of [1000, 2000, 4000, 8000, 16000, 30000, 30000].entries()) {
      await advance(delay - 1);
      expect(fetchMock, `antes da tentativa ${i + 2}`).toHaveBeenCalledTimes(i + 1);
      await advance(1);
      expect(fetchMock, `tentativa ${i + 2}`).toHaveBeenCalledTimes(i + 2);
    }
    expect(state()).toBe('reconnecting');
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it('rota do ticket com 503 também segue o backoff', async () => {
    fetchMock.mockImplementation(async () => ticketDown());
    setup();
    await flush();
    await advance(999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('stream que nunca abre (ex.: 429 TOO_MANY_STREAMS) aumenta o backoff', async () => {
    setup();
    await flush();
    act(() => FakeEventSource.last.emitError());
    await advance(1000);
    expect(FakeEventSource.instances).toHaveLength(2);
    act(() => FakeEventSource.last.emitError());
    await advance(1999);
    expect(FakeEventSource.instances).toHaveLength(2);
    await advance(1);
    expect(FakeEventSource.instances).toHaveLength(3);
  });

  /** Abre, (opcionalmente espera ou recebe algo) e cai. */
  async function openThenDrop(before: () => unknown = () => {}) {
    act(() => FakeEventSource.last.emitOpen());
    await before();
    act(() => FakeEventSource.last.emitError());
  }

  it('stream que abre e cai antes de qualquer mensagem (proxy que responde 200 e derruba): o backoff continua subindo', async () => {
    setup();
    await flush();
    await openThenDrop();
    await advance(1000);
    expect(FakeEventSource.instances).toHaveLength(2);
    await openThenDrop();
    await advance(1999);
    expect(FakeEventSource.instances).toHaveLength(2);
    await advance(1);
    expect(FakeEventSource.instances).toHaveLength(3);
    await openThenDrop();
    await advance(3999);
    expect(FakeEventSource.instances).toHaveLength(3);
    await advance(1);
    expect(FakeEventSource.instances).toHaveLength(4);
  });

  it('o backoff volta a 1 s depois da primeira mensagem do stream', async () => {
    setup();
    await flush();
    await openThenDrop();
    await advance(1000); // 2º stream; o próximo atraso seria 2 s
    await openThenDrop(() => act(() => FakeEventSource.last.emitMessage(EVENT)));
    await advance(1000);
    expect(FakeEventSource.instances).toHaveLength(3);
  });

  it('o backoff volta a 1 s depois de 30 s com o stream aberto (mesmo sem eventos)', async () => {
    setup();
    await flush();
    await openThenDrop();
    await advance(1000);
    await openThenDrop(() => advance(29_999));
    await advance(1000);
    expect(FakeEventSource.instances, 'aos 29,999 s ainda não conta').toHaveLength(2);
    await advance(1000);
    expect(FakeEventSource.instances).toHaveLength(3);

    await openThenDrop(() => advance(30_000));
    await advance(1000);
    expect(FakeEventSource.instances).toHaveLength(4);
  });

  it('o jitter muda o atraso dentro de ±20%', async () => {
    vi.mocked(Math.random).mockReturnValue(0);
    setup();
    await flush();
    act(() => FakeEventSource.last.emitError());
    await advance(799);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('event: expired fecha e reconecta na hora, sem espera e sem sair de live', async () => {
    const { state } = setup();
    await flush();
    act(() => FakeEventSource.last.emitOpen());

    act(() => FakeEventSource.last.emitNamed('expired'));
    expect(FakeEventSource.instances[0]?.closed).toBe(true);
    expect(state()).toBe('live');
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(FakeEventSource.instances).toHaveLength(2);
    expect(FakeEventSource.openCount).toBe(1);
  });

  it('ticket 401 (sessão encerrada): offline e para de tentar', async () => {
    fetchMock.mockImplementation(async () => Response.json({ ok: false }, { status: 401 }));
    const { state } = setup();
    await flush();
    expect(state()).toBe('offline');

    await advance(120_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(FakeEventSource.instances).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ticket 403 (origem recusada): offline e para de tentar', async () => {
    fetchMock.mockImplementation(async () => Response.json({ ok: false }, { status: 403 }));
    const { state } = setup();
    await flush();
    expect(state()).toBe('offline');

    await advance(120_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(FakeEventSource.instances).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('sem EventSource no navegador: offline, sem pedir ticket', async () => {
    vi.stubGlobal('EventSource', undefined);
    const { state } = setup();
    await flush();
    expect(state()).toBe('offline');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('depois de uma reconexão bem-sucedida, avisa uma vez para ressincronizar', async () => {
    const { onEvent } = setup();
    await flush();
    act(() => FakeEventSource.last.emitOpen());
    expect(onEvent).not.toHaveBeenCalled(); // a primeira conexão não ressincroniza

    act(() => FakeEventSource.last.emitError());
    await advance(1000);
    act(() => FakeEventSource.last.emitOpen());
    expect(onEvent.mock.calls).toEqual([[{ type: 'resync' }]]);

    act(() => FakeEventSource.last.emitNamed('expired'));
    await flush();
    act(() => FakeEventSource.last.emitOpen());
    expect(onEvent.mock.calls).toEqual([[{ type: 'resync' }], [{ type: 'resync' }]]);
  });

  it('voltar à aba em reconnecting tenta na hora', async () => {
    fetchMock.mockImplementationOnce(async () => {
      throw new TypeError('fetch failed');
    });
    const { state } = setup();
    await flush();
    expect(state()).toBe('reconnecting');

    await act(async () => setVisibility('hidden'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => setVisibility('visible'));
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(FakeEventSource.instances).toHaveLength(1);

    // O timer antigo foi cancelado: nada de pedido extra quando ele venceria.
    await advance(5000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('voltar à aba em live não reconecta', async () => {
    setup();
    await flush();
    act(() => FakeEventSource.last.emitOpen());
    await act(async () => setVisibility('visible'));
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('unmount fecha o EventSource e não deixa timer', async () => {
    const { hook } = setup();
    await flush();
    act(() => FakeEventSource.last.emitOpen());
    act(() => FakeEventSource.last.emitError());
    expect(vi.getTimerCount()).toBe(1);

    hook.unmount();
    expect(vi.getTimerCount()).toBe(0);
    expect(FakeEventSource.openCount).toBe(0);
    await advance(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('unmount em live: fecha o stream aberto e não deixa timer', async () => {
    const { hook } = setup();
    await flush();
    act(() => FakeEventSource.last.emitOpen());
    expect(FakeEventSource.openCount).toBe(1);

    hook.unmount();
    expect(FakeEventSource.last.closed).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('unmount com o ticket a caminho: não abre o stream depois', async () => {
    let release: (r: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((r) => (release = r)));
    const { hook } = setup();
    hook.unmount();
    release(ticketOk());
    await flush();
    expect(FakeEventSource.instances).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
