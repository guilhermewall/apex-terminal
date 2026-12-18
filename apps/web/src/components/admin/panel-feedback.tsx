'use client';

import { unstable_rethrow } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useActionState,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useOptimistic,
  useState,
} from 'react';
import { cx } from '@/components/ui/cx';
import type { AdminActionResult } from '@/lib/admin/mutations';
import type { PanelVariant } from '@/lib/admin/panel';
import { clearPanelMutation, markPanelMutation } from './panel/panel-focus';
import { feedbackId } from './panel/styles';

/**
 * Resultado das mutações do painel do admin, guardado FORA da região com chave da página.
 *
 * A região (mapa, lista e painel) remonta a cada resposta do servidor (contorno de navegação em
 * produção), inclusive a da action que revalida. O estado de `useActionState` do botão morreria
 * com ele, e o banner de erro sumiria junto com a releitura que deveria explicar. Este provedor
 * fica na raiz da página (fora do Suspense com chave) e guarda o último erro com a seleção a que
 * ele pertence (`selectionKey`); o painel remontado o mostra se ainda for a mesma seleção. Trocar
 * de seleção apaga.
 *
 * Sucesso não passa por aqui: as actions que trocam de painel redirecionam com o aviso na URL
 * (`?note=`), e o painel novo o desenha no servidor.
 */

type Feedback = { key: string; result: AdminActionResult };

type Ctx = {
  feedback: Feedback | null;
  /** Alguma mutação em andamento: os outros botões do painel ficam desabilitados. */
  busy: boolean;
  begin: () => void;
  settle: (key: string, result: AdminActionResult) => void;
};

const AdminFeedbackContext = createContext<Ctx>({
  feedback: null,
  busy: false,
  begin: () => {},
  settle: () => {},
});

export function AdminFeedbackProvider({
  selectionKey,
  children,
}: {
  selectionKey: string;
  children: ReactNode;
}) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  // Otimista: a action roda numa transição, e um setState comum só apareceria no fim dela.
  const [busy, setBusy] = useOptimistic(false);

  useEffect(() => {
    setFeedback((current) => (current && current.key !== selectionKey ? null : current));
  }, [selectionKey]);

  const begin = useCallback(() => {
    setBusy(true);
    setFeedback(null);
  }, [setBusy]);
  const settle = useCallback((key: string, result: AdminActionResult) => {
    setFeedback(result.ok ? null : { key, result });
  }, []);

  const value = useMemo(() => ({ feedback, busy, begin, settle }), [feedback, busy, begin, settle]);
  return <AdminFeedbackContext.Provider value={value}>{children}</AdminFeedbackContext.Provider>;
}

export const useAdminFeedback = () => useContext(AdminFeedbackContext);

const NETWORK_RESULT: AdminActionResult = {
  ok: false,
  refresh: false,
  banner: {
    tone: 'error',
    title: 'Não foi possível falar com o servidor.',
    detail: 'Tente de novo em alguns segundos.',
  },
};

/**
 * `useActionState` de uma ação do painel. Ao disparar: os botões travam (`busy`), o erro anterior
 * some e o foco é reservado para o painel novo (`markPanelMutation`). Ao voltar: o erro fica no
 * provedor com a seleção `key`. Um redirect (sucesso que troca de painel) sobe para o roteador.
 * Devolve `[estado, action do <form>, pendente]`; o botão fica desabilitado com `pending || busy`
 * (duplo clique não dispara duas vezes).
 */
export function usePanelAction(
  key: string,
  action: (prev: AdminActionResult, data: FormData) => Promise<AdminActionResult>,
) {
  const { begin, settle, busy } = useAdminFeedback();
  const [state, formAction, pending] = useActionState<AdminActionResult, FormData>(
    async (prev, data) => {
      begin();
      markPanelMutation();
      let result: AdminActionResult;
      try {
        result = await action(prev, data);
      } catch (error) {
        unstable_rethrow(error);
        result = NETWORK_RESULT;
      }
      // Sem releitura (rede, 403, campo inválido) nada remonta: o foco fica onde está.
      if (!result.ok && !result.refresh) clearPanelMutation();
      settle(key, result);
      return result;
    },
    { ok: true },
  );
  return { state, formAction, disabled: pending || busy };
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
