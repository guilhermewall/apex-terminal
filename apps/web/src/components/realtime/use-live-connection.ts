'use client';

import { type RealtimeEvent, realtimeEventSchema } from '@apex/contracts';
import { useEffect, useRef, useState } from 'react';

/**
 * Conexão do tempo real (spec §5 e §9). O navegador nunca vê o access token:
 * 1. pede um ticket de uso único à rota do BFF (`POST /api/realtime/ticket`, mesma origem);
 * 2. abre o `EventSource` direto na API com a `streamUrl` devolvida;
 * 3. `open` → `live`. Cada `data:` válido (`realtimeEventSchema`) vai para `onEvent`.
 *
 * Reconexão:
 * - `error` do EventSource: fecha na hora. A reconexão nativa do navegador repetiria o mesmo
 *   ticket, já gasto (401 para sempre); e um EventSource não lê o status, então 401, 429
 *   (TOO_MANY_STREAMS, que também gasta o ticket) e API dormindo parecem iguais. Por isso
 *   qualquer falha espera o backoff (1, 2, 4, 8, 16, 30 s, ±20%) antes de pedir outro ticket:
 *   nunca uma rajada de pedidos. O backoff só volta ao começo quando o stream se mostra saudável:
 *   a primeira mensagem chegou, ou ele ficou aberto por 30 s. Só o `open` não basta: um proxy que
 *   responde 200 e derruba em seguida faria uma tentativa por segundo para sempre (os `: ping` do
 *   heartbeat são comentários, o EventSource não os entrega);
 * - `event: expired` (fim da vida máxima do stream): ticket novo na hora, sem sair de `live`;
 * - rota do ticket com 401 (sessão encerrada) ou 403 (origem recusada): `offline` e para;
 * - sem `EventSource` no navegador: `offline`;
 * - depois de qualquer reconexão que abriu, `onEvent({ type: 'resync' })` uma vez: eventos podem
 *   ter se perdido no intervalo;
 * - a aba volta a ficar visível durante a espera: tenta na hora.
 * No unmount fecha o stream, cancela o pedido do ticket e o timer.
 */
export type LiveConnectionState = 'connecting' | 'live' | 'reconnecting' | 'offline';

/** Um evento do stream, ou o aviso de que eventos podem ter se perdido (releia tudo). */
export type LiveSignal = RealtimeEvent | { type: 'resync' };

export const TICKET_PATH = '/api/realtime/ticket';

const BACKOFF_MS = [1000, 2000, 4000, 8000, 16000, 30000] as const;
/** Aberto por tanto tempo sem cair, o stream conta como saudável (zera o backoff). */
const HEALTHY_AFTER_MS = 30_000;
const JITTER = 0.2;

/** Espera antes da tentativa `attempt` (0 = a primeira depois de uma falha), com ±20% de jitter. */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const base = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)]!;
  return Math.round(base * (1 - JITTER + 2 * JITTER * random()));
}

const parseJson = (text: unknown): unknown => {
  if (typeof text !== 'string') return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

type TicketOutcome = { kind: 'ok'; streamUrl: string } | { kind: 'ended' } | { kind: 'retry' };

async function requestTicket(signal: AbortSignal): Promise<TicketOutcome> {
  try {
    const res = await fetch(TICKET_PATH, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json' },
      signal,
    });
    if (res.status === 401 || res.status === 403) return { kind: 'ended' };
    if (!res.ok) return { kind: 'retry' };
    const body = (await res.json()) as { ok?: unknown; streamUrl?: unknown } | null;
    return body?.ok === true && typeof body.streamUrl === 'string'
      ? { kind: 'ok', streamUrl: body.streamUrl }
      : { kind: 'retry' };
  } catch {
    return { kind: 'retry' };
  }
}

export function useLiveConnection(onEvent: (signal: LiveSignal) => void): LiveConnectionState {
  const [state, setState] = useState<LiveConnectionState>('connecting');
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  });

  useEffect(() => {
    if (typeof window.EventSource !== 'function') {
      setState('offline');
      return;
    }

    let disposed = false;
    let source: EventSource | null = null;
    let controller: AbortController | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let healthyTimer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let openedBefore = false;

    const closeSource = () => {
      clearTimeout(healthyTimer);
      healthyTimer = undefined;
      source?.close();
      source = null;
    };
    const healthy = () => {
      clearTimeout(healthyTimer);
      healthyTimer = undefined;
      attempt = 0;
    };

    const retryLater = () => {
      closeSource();
      setState('reconnecting');
      const delay = backoffDelay(attempt);
      attempt += 1;
      retryTimer = setTimeout(() => {
        retryTimer = undefined;
        void connect();
      }, delay);
    };

    const open = (url: string) => {
      const es = new EventSource(url);
      source = es;
      const current = () => !disposed && source === es;
      es.addEventListener('open', () => {
        if (!current()) return;
        healthyTimer = setTimeout(healthy, HEALTHY_AFTER_MS);
        setState('live');
        if (openedBefore) onEventRef.current({ type: 'resync' });
        openedBefore = true;
      });
      es.addEventListener('message', (message) => {
        if (!current()) return;
        healthy();
        const parsed = realtimeEventSchema.safeParse(parseJson((message as MessageEvent).data));
        if (parsed.success) onEventRef.current(parsed.data);
      });
      es.addEventListener('expired', () => {
        if (!current()) return;
        healthy(); // viveu a vida inteira: saudável
        closeSource();
        void connect();
      });
      es.addEventListener('error', () => {
        if (current()) retryLater();
      });
    };

    async function connect() {
      controller = new AbortController();
      const outcome = await requestTicket(controller.signal);
      if (disposed) return;
      if (outcome.kind === 'ended') {
        setState('offline');
        return;
      }
      if (outcome.kind === 'retry') {
        retryLater();
        return;
      }
      open(outcome.streamUrl);
    }

    const onVisibility = () => {
      if (document.visibilityState !== 'visible' || retryTimer === undefined) return;
      clearTimeout(retryTimer);
      retryTimer = undefined;
      void connect();
    };
    document.addEventListener('visibilitychange', onVisibility);
    void connect();

    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      retryTimer = undefined;
      controller?.abort();
      closeSource();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return state;
}
