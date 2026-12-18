'use client';

import { useRouter } from 'next/navigation';
import {
  createContext,
  type FormEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { LiveUpdates } from '@/components/realtime/live-updates';
import { cx } from '@/components/ui/cx';
import { sameBoardHref } from '@/lib/admin/board-query';
import type { PanelEndpoint } from '@/lib/admin/mutation-endpoints';
import type { AdminActionResult } from '@/lib/admin/mutations';
import type { PanelVariant } from '@/lib/admin/panel';
import { clearPanelMutation, expectPanelAt, markPanelMutation } from './panel/panel-focus';
import { feedbackId } from './panel/styles';

/**
 * Resultado das mutações do painel do admin, guardado FORA da região com chave da página.
 *
 * A região (mapa, lista e painel) remonta a cada resposta do servidor (contorno de navegação em
 * produção). O estado do botão morreria com ela, e o banner de erro sumiria junto com a releitura
 * que deveria explicar. Este provedor fica na raiz da página (fora do Suspense com chave) e guarda
 * o último erro com a seleção a que ele pertence (`selectionKey`); o painel remontado o mostra se
 * ainda for a mesma seleção. Trocar de seleção apaga.
 *
 * `busy` trava os outros botões do painel enquanto um pedido está no ar: liga no envio e desliga
 * quando a resposta da rota chega (estado comum de React, sem transição nem action).
 */

type Feedback = { key: string; result: AdminActionResult };

type Ctx = {
  feedback: Feedback | null;
  /** Algum pedido de mutação no ar: os outros botões do painel ficam desabilitados. */
  busy: boolean;
  begin: () => void;
  /** `hold`: o sucesso navegou; `busy` fica ligado até a página de destino chegar. */
  settle: (key: string, result: AdminActionResult, hold?: boolean) => void;
};

const AdminFeedbackContext = createContext<Ctx>({
  feedback: null,
  busy: false,
  begin: () => {},
  settle: () => {},
});

/** Se a página de destino nunca chegar, a trava do sucesso não pode durar para sempre. */
const HOLD_FALLBACK_MS = 15_000;

export function AdminFeedbackProvider({
  selectionKey,
  stateHref,
  children,
}: {
  selectionKey: string;
  /** O endereço do estado que a página desenhou: quando muda, a navegação de uma mutação chegou. */
  stateHref?: string;
  children: ReactNode;
}) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const clearHold = useCallback(() => {
    clearTimeout(holdTimer.current);
    holdTimer.current = undefined;
  }, []);
  useEffect(() => clearHold, [clearHold]);

  // Trocar de seleção apaga o erro de outra seleção (o de destino de uma falha que navegou, com
  // `feedbackKey`, fica).
  useEffect(() => {
    setFeedback((current) => (current && current.key !== selectionKey ? null : current));
  }, [selectionKey]);

  // Uma página nova chegou (outra seleção ou outro estado, ex.: o aviso de confirmar no mesmo
  // slot): solta a trava que o sucesso com navegação deixou ligada.
  useEffect(() => {
    clearHold();
    setBusy(false);
  }, [selectionKey, stateHref, clearHold]);

  const begin = useCallback(() => {
    clearHold();
    setBusy(true);
    setFeedback(null);
  }, [clearHold]);
  const settle = useCallback(
    (key: string, result: AdminActionResult, hold = false) => {
      clearHold();
      if (hold) holdTimer.current = setTimeout(() => setBusy(false), HOLD_FALLBACK_MS);
      else setBusy(false);
      setFeedback(!result.ok && result.banner ? { key, result } : null);
    },
    [clearHold],
  );

  const value = useMemo(() => ({ feedback, busy, begin, settle }), [feedback, busy, begin, settle]);
  return <AdminFeedbackContext.Provider value={value}>{children}</AdminFeedbackContext.Provider>;
}

export const useAdminFeedback = () => useContext(AdminFeedbackContext);

/**
 * Tempo real do admin de slots (Plano 4): relê o mapa quando qualquer reserva ou slot muda, sem
 * indicador. Fica no provedor, fora da região com chave. Enquanto uma mutação do painel está no ar
 * (`busy`, que inclui a trava do sucesso até a página de destino chegar), o refresh espera: um
 * `router.refresh()` no meio do `router.replace` da mutação brigaria com ele. Quando a trava solta,
 * o refresh adiado roda uma vez.
 */
export function AdminLiveUpdates() {
  const { busy } = useAdminFeedback();
  return <LiveUpdates match="all" paused={busy} />;
}

const NETWORK_RESULT: AdminActionResult = {
  ok: false,
  refresh: false,
  banner: {
    tone: 'error',
    title: 'Não foi possível falar com o servidor.',
    detail: 'Tente de novo em alguns segundos.',
  },
};

const here = () => `${window.location.pathname}${window.location.search}`;

/** Manda o formulário à rota do BFF e lê o `AdminActionResult`; rede ou resposta estranha: banner. */
async function send(endpoint: PanelEndpoint, data: FormData): Promise<AdminActionResult> {
  try {
    const res = await fetch(endpoint.url, {
      method: endpoint.method,
      body: data,
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
    });
    const body = (await res.json()) as AdminActionResult;
    return typeof body?.ok === 'boolean' ? body : NETWORK_RESULT;
  } catch {
    return NETWORK_RESULT;
  }
}

/**
 * Uma ação do painel (Ruling R14: rota do BFF, não Server Action). O `<form>` recebe `onSubmit`:
 * `preventDefault`, `fetch` e, com a resposta:
 * - `login` (sessão acabou): vai para o login "expirado", que volta ao painel;
 * - `href` de outro estado (criar, remover, confirmar; ou a falha que leva a outra seleção, com o
 *   banner preso a ela por `feedbackKey`): o foco espera a página desse endereço (`expectPanelAt`)
 *   e o cliente navega com `router.replace(href, { scroll: false })`, a mesma chamada do clique
 *   no mapa;
 * - sucesso sem `href` (check-in, concluir) ou recusa que mudou o que se via (409/422/404,
 *   `refresh`): `router.refresh()`, porque a rota já revalidou e a tela precisa da situação de
 *   agora (antes, a resposta da Server Action trazia a página relida);
 * - recusa sem releitura (rede, 403, campo inválido): só o banner, o foco fica onde está.
 * O botão fica desabilitado com `pending || busy` até a resposta chegar. O sucesso que troca de
 * painel continua travado até a página de destino chegar (o provedor solta quando `stateHref`
 * muda), para nenhum botão repetir ou atropelar a mutação já feita. Se o usuário abriu outro slot
 * enquanto o pedido estava no ar, a resposta não navega nem relê.
 * O painel do admin precisa de JavaScript (sem envio nativo do formulário).
 */
export function usePanelMutation(key: string, endpoint: PanelEndpoint) {
  const router = useRouter();
  const { begin, settle, busy } = useAdminFeedback();
  const [pending, setPending] = useState(false);

  async function run(data: FormData) {
    setPending(true);
    begin();
    markPanelMutation();
    const origin = here();
    const result = await send(endpoint, data);
    if (!sameBoardHref(origin, here())) {
      // O usuário abriu outro slot enquanto o pedido estava no ar: a resposta não manda mais na
      // tela (nem navega, nem relê, nem leva o foco).
      clearPanelMutation();
      settle(result.feedbackKey ?? key, result);
      setPending(false);
      return;
    }
    if (result.login) {
      clearPanelMutation();
      settle(key, { ok: true });
      router.replace(result.login);
      return;
    }
    const target = result.href && !sameBoardHref(result.href, here()) ? result.href : null;
    settle(result.feedbackKey ?? key, result, result.ok && !!target);
    if (target) {
      expectPanelAt(target);
      router.replace(target, { scroll: false });
    } else if (result.ok || result.refresh) {
      router.refresh();
    } else {
      // Sem releitura nada remonta: o foco fica onde está, e dá para tentar de novo.
      clearPanelMutation();
    }
    // O sucesso que troca de painel fica travado por `busy` (com o limite de 15 s do provedor); o
    // `pending` local solta sempre, senão a trava nunca teria como acabar.
    setPending(false);
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || busy) return;
    void run(new FormData(event.currentTarget));
  };
  return { onSubmit, disabled: pending || busy };
}

/** Caixa de erro do painel: o `removeErr` do protótipo (AdminSlots.dc.html:164; Mobile :120). */
export const PANEL_ALERT =
  'm-0 rounded-button border border-error-banner-border bg-error-banner-bg px-3.5 py-3 text-sm leading-[1.45] text-error-banner-fg';

/** O texto do banner: título e, quando há, o detalhe ("O mapa já mostra a situação atual."). */
export const bannerText = (banner: NonNullable<AdminActionResult['banner']>) =>
  banner.detail ? `${banner.title} ${banner.detail}` : banner.title;

/**
 * Erro da última mutação desta seleção, no lugar do `removeErr` do protótipo. Não aparece em
 * outra seleção nem sem erro. Focável por programa: o foco vai para ele depois da releitura.
 */
export function PanelFeedback({
  selectionKey,
  variant,
  className,
}: {
  selectionKey: string;
  variant: PanelVariant;
  className?: string;
}) {
  const { feedback } = useAdminFeedback();
  const banner = feedback?.key === selectionKey ? feedback.result.banner : undefined;
  if (!banner) return null;
  return (
    <p
      id={feedbackId(variant)}
      role="alert"
      tabIndex={-1}
      className={cx(PANEL_ALERT, 'outline-none', className)}
    >
      {bannerText(banner)}
    </p>
  );
}

/**
 * Tira o aviso efêmero (`?note=`, `&rejected=`) da barra de endereço depois que o painel o
 * mostrou: recarregar ou compartilhar a URL não repete "removido" nem "confirmada". Usa o
 * `history.replaceState` nativo, que o App Router acompanha sem buscar a página de novo (o aviso
 * continua na tela até a próxima navegação). `token` muda a cada resposta da página.
 */
export function NoteCleanup({ token }: { token: string }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('note') && !url.searchParams.has('rejected')) return;
    url.searchParams.delete('note');
    url.searchParams.delete('rejected');
    const query = url.searchParams.toString().replace(/%3A/g, ':');
    window.history.replaceState(null, '', `${url.pathname}${query ? `?${query}` : ''}`);
  }, [token]);
  return null;
}
