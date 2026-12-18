'use client';

import { useRouter } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';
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
 * - foco: depois de um refresh, devolve o foco ao equivalente do elemento que o tinha (P6);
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

/** Quanto tempo esperar a região nova chegar para devolver o foco. */
const FOCUS_WATCH_MS = 10_000;
const noop = () => {};

/**
 * Foco depois de um refresh do tempo real (Ruling P6). A releitura remonta a região com chave, e o
 * elemento com foco (um slot do mapa, uma linha da listagem) sai do DOM: o foco cairia no <body>.
 * Antes do refresh guarda como reencontrar o elemento (mesmo `id`; para links, mesmo `href`) e,
 * quando ele sai do DOM com o foco no <body>, foca o equivalente novo assim que ele aparece, sem
 * rolar a tela. Se a pessoa levou o foco para outro lugar nesse meio-tempo, não mexe. Melhor
 * esforço: sem id nem href, ou sem equivalente em 10 s, desiste. Devolve a função que para.
 */
function keepFocusAcrossRefresh(): () => void {
  const before = document.activeElement;
  if (!(before instanceof HTMLElement) || before === document.body) return noop;
  const id = before.id || null;
  const href = before instanceof HTMLAnchorElement ? before.getAttribute('href') : null;
  if (!id && href === null) return noop;
  if (typeof MutationObserver !== 'function') return noop;

  const find = (): HTMLElement | null => {
    if (id) return document.getElementById(id);
    return (
      [...document.querySelectorAll<HTMLAnchorElement>('a[href]')].find(
        (a) => a.getAttribute('href') === href,
      ) ?? null
    );
  };

  /** true: terminou (devolveu o foco, ou a pessoa o levou para outro lugar). */
  const settle = (): boolean => {
    const active = document.activeElement;
    if (before.isConnected) return active !== before; // ainda não remontou; se o foco saiu, desiste
    if (active && active !== document.body) return true; // a pessoa já focou outra coisa
    const next = find();
    if (!next) return false; // a região nova ainda não chegou
    next.focus({ preventScroll: true });
    return true;
  };

  const observer = new MutationObserver(() => {
    if (settle()) stop();
  });
  const timer = setTimeout(() => stop(), FOCUS_WATCH_MS);
  function stop() {
    observer.disconnect();
    clearTimeout(timer);
  }
  observer.observe(document.body, { subtree: true, childList: true });
  return stop;
}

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
  useLayoutEffect(() => {
    live.current = { router, reservationId, paused };
  });
  const control = useRef<{ signal: () => void; recheck: () => void } | null>(null);

  useEffect(() => {
    let windowTimer: ReturnType<typeof setTimeout> | undefined;
    let focusTimer: ReturnType<typeof setTimeout> | undefined;
    let deferred = false;
    let observer: MutationObserver | null = null;
    let stopFocusWatch = noop;

    const refresh = () => {
      stopFocusWatch();
      stopFocusWatch = keepFocusAcrossRefresh();
      live.current.router.refresh();
    };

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
      refresh();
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
        refresh();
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
      stopFocusWatch();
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

// Ruling P5: conectando aparece como ao vivo; a primeira falha leva a "Reconectando".
const indicatorState = (state: LiveConnectionState): LiveIndicatorState =>
  state === 'connecting' ? 'live' : state;

/**
 * O indicador da faixa da listagem no estado da conexão do `<LiveUpdates>` em volta. Enquanto
 * conecta, já mostra "ao vivo" (Ruling P5): sem o ponto surgindo depois do carregamento.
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
