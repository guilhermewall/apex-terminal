'use client';

import { unstable_rethrow, useRouter } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useActionState,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
} from 'react';
import { cx } from '@/components/ui/cx';
import { sameBoardHref } from '@/lib/admin/board-query';
import type { AdminActionResult } from '@/lib/admin/mutations';
import type { PanelVariant } from '@/lib/admin/panel';
import { clearPanelMutation, expectPanelAt, markPanelMutation } from './panel/panel-focus';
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
 * Sucesso não guarda nada aqui: as actions que trocam de painel devolvem o endereço do estado novo
 * com o aviso na URL (`?note=`), o provedor navega para ele (`navigate`) e o painel novo o desenha
 * no servidor. A navegação fica aqui, fora da região, porque o botão que a disparou desmonta com a
 * resposta; `busy` só volta a false quando uma região nova monta (`RegionArrived`), com um teto
 * de tempo (`NAVIGATION_TIMEOUT_MS`).
 */

type Feedback = { key: string; result: AdminActionResult };

type Ctx = {
  feedback: Feedback | null;
  /** Alguma mutação em andamento: os outros botões do painel ficam desabilitados. */
  busy: boolean;
  begin: () => void;
  settle: (key: string, result: AdminActionResult) => void;
  /** Vai para o estado que a action pediu (`router.replace`, depois do commit da resposta dela). */
  navigate: (href: string) => void;
  /** Uma região da página montou: o token da resposta e o endereço que ela leu. */
  regionArrived: (token: string, href: string) => void;
};

const AdminFeedbackContext = createContext<Ctx>({
  feedback: null,
  busy: false,
  begin: () => {},
  settle: () => {},
  navigate: () => {},
  regionArrived: () => {},
});

/** Teto de espera pela página depois de uma mutação: passado isso, os botões destravam. */
export const NAVIGATION_TIMEOUT_MS = 10_000;
/** Intervalo dos "empurrões" de render enquanto a página pedida não chega (ver o provedor). */
const NUDGE_MS = 150;

/**
 * Fica dentro da região com chave da página: monta a cada resposta do servidor e avisa o provedor
 * (`token` = a chave da região; `href` = o endereço cru que a página leu, com o aviso). É o sinal
 * de que a navegação depois de uma mutação chegou, sem depender do fim de uma transição.
 */
export function RegionArrived({ token, href }: { token: string; href: string }) {
  const { regionArrived } = useAdminFeedback();
  useEffect(() => regionArrived(token, href), [regionArrived, token, href]);
  return null;
}

export function AdminFeedbackProvider({
  selectionKey,
  children,
}: {
  selectionKey: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  // Otimista: a action roda numa transição, e um setState comum só apareceria no fim dela.
  const [acting, setBusy] = useOptimistic(false);
  // A navegação que a action pediu: o destino (`target`), o endereço em que a mutação foi
  // disparada (`origin`) e se o `router.replace` já saiu (`sent`).
  const [nav, setNav] = useState<{ target: string; origin: string; sent: boolean } | null>(null);
  // A última região que montou (`RegionArrived`): o token da resposta e o endereço que ela leu.
  const [arrived, setArrived] = useState<{ token: string; href: string } | null>(null);
  const busy = acting || nav !== null;

  // A navegação começa depois do commit da resposta da action (a fila do roteador já terminou a
  // action; disparada antes, ela a descartaria), e numa TAREFA NOVA (`setTimeout` 0), como um
  // clique do usuário: chamada direto do efeito passivo, ela nascia dentro do commit da transição
  // da action. A chamada é um `router.replace` puro, sem `startTransition` nosso em volta: o mesmo
  // formato do clique no mapa (`PushButton`). Ver "Contorno" no README do web.
  // (O timer não é cancelado pela troca de `nav` logo abaixo, só ao desmontar.)
  const dispatch = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(dispatch.current ?? undefined), []);
  useEffect(() => {
    if (!nav || nav.sent) return;
    const { target } = nav;
    setNav({ ...nav, sent: true });
    dispatch.current = setTimeout(() => router.replace(target, { scroll: false }), 0);
  }, [nav, router]);

  // Quando destravar, pelo ENDEREÇO que a região que chegou leu (não pelo token: a resposta
  // revalidada da própria action também monta uma região nova, no endereço de origem, e pode
  // chegar antes ou depois do disparo):
  // - o destino chegou: destrava;
  // - o endereço de origem (a resposta da action, ou outra releitura dele): continua esperando;
  // - outro endereço (o usuário abriu outra página no meio): destrava, e a mutação não vale mais
  //   para o foco.
  // Enquanto espera:
  // - um "empurrão" a cada NUDGE_MS: a sonda de produção mostrou a navegação de "criar" parada
  //   com o RSC já recebido, até QUALQUER outra atualização acontecer (o setState do teto de tempo
  //   a soltava em exatos 10 s; um resize da janela soltava um "remover" preso). Toda atualização
  //   agendada no root faz o React tentar de novo as transições suspensas; este estado local não
  //   entra no contexto, então o render é só do provedor (os filhos são os mesmos elementos);
  // - o teto de tempo: se nada chegar, os botões destravam e nunca ficam presos.
  const [, nudge] = useState(0);
  useEffect(() => {
    if (!nav?.sent) return;
    if (arrived && sameBoardHref(arrived.href, nav.target)) {
      setNav(null);
      return;
    }
    if (arrived && !sameBoardHref(arrived.href, nav.origin)) {
      setNav(null);
      clearPanelMutation();
      return;
    }
    const ticker = setInterval(() => nudge((n) => n + 1), NUDGE_MS);
    const timer = setTimeout(() => {
      setNav(null);
      clearPanelMutation();
    }, NAVIGATION_TIMEOUT_MS);
    return () => {
      clearInterval(ticker);
      clearTimeout(timer);
    };
  }, [nav, arrived]);

  // Trocar de seleção apaga o erro; com uma navegação pedida ou em curso ainda não (a seleção de
  // destino chega no fim, e o banner pode ser dela: `feedbackKey`). Compara com a última seleção
  // assentada.
  const settled = useRef(selectionKey);
  useEffect(() => {
    if (nav || settled.current === selectionKey) return;
    settled.current = selectionKey;
    setFeedback((current) => (current && current.key !== selectionKey ? null : current));
  }, [selectionKey, nav]);

  const begin = useCallback(() => {
    setBusy(true);
    setFeedback(null);
  }, [setBusy]);
  const settle = useCallback((key: string, result: AdminActionResult) => {
    setFeedback(result.ok ? null : { key, result });
  }, []);

  const navigate = useCallback(
    (target: string) => setNav({ target, origin: here(), sent: false }),
    [],
  );
  const regionArrived = useCallback(
    (token: string, href: string) => setArrived({ token, href }),
    [],
  );

  const value = useMemo(
    () => ({ feedback, busy, begin, settle, navigate, regionArrived }),
    [feedback, busy, begin, settle, navigate, regionArrived],
  );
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

const here = () => `${window.location.pathname}${window.location.search}`;

/**
 * `useActionState` de uma ação do painel. Ao disparar: os botões travam (`busy`), o erro anterior
 * some e o foco é reservado para o painel novo (`markPanelMutation`). Ao voltar:
 * - com `href` de outro estado (criar, remover, confirmar; ou a falha que leva a outra seleção):
 *   o foco espera a página desse endereço (`expectPanelAt`) e o provedor navega para ela;
 * - o erro fica no provedor com a seleção `feedbackKey` (a de destino) ou `key`.
 * Só o 401 sobe como redirect (login), para o roteador. Devolve `[estado, action do <form>,
 * pendente]`; o botão fica desabilitado com `pending || busy` (duplo clique não dispara duas vezes,
 * e nada dispara enquanto a navegação não chega).
 */
export function usePanelAction(
  key: string,
  action: (prev: AdminActionResult, data: FormData) => Promise<AdminActionResult>,
) {
  const { begin, settle, busy, navigate } = useAdminFeedback();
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
      const target = result.href && !sameBoardHref(result.href, here()) ? result.href : null;
      if (target) expectPanelAt(target);
      // Sem releitura (rede, 403, campo inválido) nada remonta: o foco fica onde está.
      else if (!result.ok && !result.refresh) clearPanelMutation();
      settle(result.feedbackKey ?? key, result);
      if (target) navigate(target);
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
