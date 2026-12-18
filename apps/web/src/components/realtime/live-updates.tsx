'use client';

import { useRouter } from 'next/navigation';
import { createContext, type ReactNode, useContext, useEffect, useRef } from 'react';
import { type LiveIndicatorState, LiveStatus } from '@/components/reservations/list/live-status';
import {
  type LiveConnectionState,
  type LiveSignal,
  useLiveConnection,
} from './use-live-connection';

/**
 * Telas autenticadas que se atualizam sozinhas (Plano 4). Abre uma conexão de tempo real
 * (`useLiveConnection`) e reage aos eventos com `router.refresh()`: os dados vêm pelo caminho
 * autenticado de sempre (o evento só traz tipo, ids e hora).
 *
 * - `match`: `"all"` (listagem, admin de slots) ou `{ reservationId }` (detalhe: só eventos dessa
 *   reserva). `resync` (depois de uma reconexão) relê sempre;
 * - agrupamento: uma `router.refresh()` por janela de 500 ms (confirmar com 3 pedidos em conflito
 *   gera 4 eventos);
 * - adiamento: com o foco num campo editável dentro de `<main>`, com um diálogo aberto
 *   (`[role="dialog"][data-state="open"]`) ou com `paused` (a página pede, ex.: uma mutação do
 *   admin no ar), o refresh espera e roda uma vez quando a pessoa sai do campo, o diálogo fecha
 *   ou `paused` solta. Sem isso, a releitura remontaria a região e apagaria o que foi digitado.
 *
 * Fica fora do `<Suspense key>` das páginas (que remonta a cada resposta), então a conexão
 * sobrevive às navegações de filtro e de dia. Não desenha nada: o indicador é o `<LiveIndicator>`,
 * que lê o estado daqui. Uma conexão por página, mesmo com dois indicadores (desktop e celular
 * estão os dois no HTML): cada stream conta no limite de 5 por usuário.
 */
type Match = 'all' | { reservationId: string };

const WINDOW_MS = 500;
const OPEN_DIALOG = '[role="dialog"][data-state="open"]';
const NOT_EDITABLE_INPUTS = new Set([
  'button',
  'submit',
  'reset',
  'checkbox',
  'radio',
  'range',
  'color',
  'file',
  'image',
  'hidden',
]);

function isEditing(): boolean {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement) || !el.closest('main')) return false;
  if (el instanceof HTMLInputElement) return !NOT_EDITABLE_INPUTS.has(el.type);
  return (
    el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || el.isContentEditable
  );
}

const dialogOpen = () => document.querySelector(OPEN_DIALOG) !== null;

const LiveStateContext = createContext<LiveConnectionState>('offline');

export function LiveUpdates({
  match,
  paused = false,
  children,
}: {
  match: Match;
  paused?: boolean;
  children?: ReactNode;
}) {
  const router = useRouter();
  const reservationId = match === 'all' ? null : match.reservationId;

  // Tudo o que os callbacks leem fica em refs: a conexão não reabre quando a página re-renderiza.
  const live = useRef({ router, reservationId, paused });
  live.current = { router, reservationId, paused };
  const control = useRef<{ signal: () => void; recheck: () => void } | null>(null);

  useEffect(() => {
    let windowTimer: ReturnType<typeof setTimeout> | undefined;
    let focusTimer: ReturnType<typeof setTimeout> | undefined;
    let deferred = false;
    let observer: MutationObserver | null = null;

    const blocked = () => live.current.paused || isEditing() || dialogOpen();

    const stopWatching = () => {
      observer?.disconnect();
      observer = null;
      document.removeEventListener('focusout', onFocusOut);
      clearTimeout(focusTimer);
      focusTimer = undefined;
    };

    const recheck = () => {
      if (!deferred || blocked()) return;
      deferred = false;
      stopWatching();
      live.current.router.refresh();
    };

    // O foco ainda não chegou ao próximo elemento durante o focusout: confere logo depois, para
    // passar de um campo a outro do mesmo formulário não contar como sair.
    function onFocusOut() {
      clearTimeout(focusTimer);
      focusTimer = setTimeout(recheck, 0);
    }

    const startWatching = () => {
      document.addEventListener('focusout', onFocusOut);
      if (typeof MutationObserver === 'function') {
        observer = new MutationObserver(recheck);
        observer.observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['data-state'],
        });
      }
    };

    const flush = () => {
      windowTimer = undefined;
      if (!blocked()) {
        live.current.router.refresh();
        return;
      }
      if (!deferred) {
        deferred = true;
        startWatching();
      }
    };

    control.current = {
      signal: () => {
        if (deferred || windowTimer !== undefined) return;
        windowTimer = setTimeout(flush, WINDOW_MS);
      },
      recheck,
    };

    return () => {
      control.current = null;
      clearTimeout(windowTimer);
      stopWatching();
    };
  }, []);

  // `paused` soltou: o refresh adiado roda agora.
  useEffect(() => {
    if (!paused) control.current?.recheck();
  }, [paused]);

  const state = useLiveConnection((signal: LiveSignal) => {
    const wanted = live.current.reservationId;
    if (signal.type !== 'resync' && wanted !== null && signal.reservationId !== wanted) return;
    control.current?.signal();
  });

  return <LiveStateContext.Provider value={state}>{children}</LiveStateContext.Provider>;
}

const indicatorState = (state: LiveConnectionState): LiveIndicatorState =>
  state === 'connecting' ? 'offline' : state;

/**
 * O indicador da faixa da listagem no estado da conexão do `<LiveUpdates>` em volta. Antes do
 * primeiro `open` ele não promete nada ("Atualizado às 14:52", sem ponto).
 */
export function LiveIndicator({
  at,
  compact = false,
  className,
}: {
  at: string;
  compact?: boolean;
  className?: string;
}) {
  const state = useContext(LiveStateContext);
  return (
    <LiveStatus
      at={at}
      state={indicatorState(state)}
      compact={compact}
      {...(className && { className })}
    />
  );
}
