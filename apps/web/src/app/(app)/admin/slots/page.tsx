import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { DayNav } from '@/components/admin/day-nav';
import { MobileBoardSummary, ResourceChips, SlotBoard } from '@/components/admin/slot-board';
import { BoardRegionSkeleton, MobileRegionSkeleton } from '@/components/admin/board-skeleton';
import { PushButton } from '@/components/admin/board-click';
import { MobileSlotList, SlotList } from '@/components/admin/slot-list';
import { Panel } from '@/components/admin/panel/panel';
import { PanelFocus } from '@/components/admin/panel/panel-focus';
import { PanelSheet } from '@/components/admin/panel/panel-sheet';
import { feedbackId, noticeId } from '@/components/admin/panel/styles';
import {
  AdminFeedbackProvider,
  AdminLiveUpdates,
  NoteCleanup,
} from '@/components/admin/panel-feedback';
import { ScrollToPanel } from '@/components/admin/panel/scroll-to-panel';
import type { LiveProposalProps } from '@/components/admin/live-proposal';
import { roleLabel } from '@/components/shell/user-identity';
import { buildBoardView, type BoardView } from '@/lib/admin/board';
import { loadSlotBoard } from '@/lib/admin/board-data';
import {
  ADMIN_SLOTS_PATH,
  boardHref,
  noteHref,
  parseBoardNote,
  parseBoardQuery,
  type BoardSelection,
  type RawSearchParams,
  rawTimes,
  reconcileSelection,
} from '@/lib/admin/board-query';
import {
  PANEL_HEADING_ID,
  type PanelModel,
  panelWithNotice,
  selectionKey,
} from '@/lib/admin/panel';
import { loadPanel } from '@/lib/admin/panel-data';
import { getShellUser } from '@/lib/auth/current-user';
import { loginRedirect } from '@/lib/auth/middleware-decision';
import { requireRole } from '@/lib/auth/require-role';
import { formatDayCompact, noonInSaoPaulo } from '@/lib/format/datetime';
import { listDayTitle } from '@/lib/reservations/list-row';

export const metadata: Metadata = { title: 'Slots' };

/**
 * Admin de slots (AdminSlots.dc.html no desktop, MobileAdminSlots.dc.html no celular). Só ADMIN.
 * Server Component: o estado inteiro vem da URL (`?date=&slot=` ou `?date=&resource=&start=&end=`),
 * lido por `parseBoardQuery` (valor ruim cai no padrão: hoje, sem seleção; nunca 500) e conferido
 * contra o board do dia por `reconcileSelection` (slot de outro dia ou removido vira "nenhum").
 * Os cliques no mapa só reescrevem a URL (`PushButton`), e esta página lê de novo.
 *
 * Contorno de navegação em produção, o mesmo da listagem (reservations/page.tsx): as faixas (título
 * e navegação de dia no desktop, topo no celular) ficam fora do Suspense e continuam montadas; a
 * região de dados (mapa, lista e o lugar do painel) fica num <Suspense> com chave nova a CADA
 * resposta (URL + hora da busca). Sem o limite novo, a transição do App Router às vezes nunca
 * terminava no build de produção (React 19.2 do Next 15.5 suspenso em linhas do payload RSC que já
 * tinham chegado), e esta tela navega a cada clique no mapa e a cada troca de dia.
 *
 * O painel contextual (Tarefa 7) entra no <aside> "Detalhes da seleção" do desktop e numa folha
 * no celular, dentro da mesma região com chave. Os dados dele (`loadPanel`: pedidos do slot
 * pendente, a reserva do slot ocupado) são lidos aqui, depois do board, para que a região chegue
 * inteira numa linha do payload; uma falha deles vira aviso no painel, nunca a tela de erro.
 * Como a região remonta a cada resposta, o foco do teclado cairia no <body> depois de cada clique
 * no mapa: `PanelFocus` o leva ao título do painel no desktop (R10); no celular a folha cuida.
 *
 * Mutações (Tarefa 8, Ruling R14): os botões do painel chamam as rotas do BFF
 * (`app/api/admin/...`) com `fetch`, não Server Actions. O erro de uma delas fica em
 * `AdminFeedbackProvider`, fora da região com chave (que remonta com a releitura); o sucesso que
 * troca de painel volta com o endereço novo, o cliente navega para ele (`router.replace`, como o
 * clique no mapa), e o aviso chega pela URL (`?note=`, `parseBoardNote`), é desenhado aqui no
 * servidor e sai da barra de endereço logo depois (`NoteCleanup`). O painel precisa de JavaScript. Depois de uma mutação o foco
 * vai para o resultado (erro ou aviso) ou para o título do painel.
 *
 * Tempo real: <AdminLiveUpdates> relê o mapa quando outra pessoa muda uma reserva ou um
 * slot, sem indicador; espera enquanto se digita no formulário, a folha (diálogo) está aberta ou
 * uma mutação do painel está no ar.
 */
export default async function AdminSlotsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const session = await requireRole(['ADMIN'], ADMIN_SLOTS_PATH);
  const now = new Date();
  const params = await searchParams;
  const query = parseBoardQuery(params, now);
  const requested = boardHref(query.date, query.selection, query.focusResourceId);
  const [shellUser, result] = await Promise.all([
    getShellUser(),
    loadSlotBoard(query.date, session.accessToken),
  ]);

  if (result.kind === 'unauthenticated') redirect(loginRedirect(requested, true));
  if (result.kind === 'forbidden') {
    redirect(`/forbidden?${new URLSearchParams({ from: ADMIN_SLOTS_PATH }).toString()}`);
  }
  if (result.kind === 'invalid') {
    // O parse já valida a data; se a API ainda recusar, o mapa de hoje sem nada na URL. Se nem
    // ele passa, é erro de verdade (error.tsx), e não um laço de redirects.
    if (Object.keys(params).length === 0) {
      throw new Error('A API recusou o dia padrão do mapa de slots.');
    }
    redirect(ADMIN_SLOTS_PATH);
  }
  // Sem board não há o que mostrar: a tela de erro do shell, com "Tentar novamente".
  if (result.kind === 'network') throw new Error('Não foi possível carregar o mapa de slots.');

  const selection = reconcileSelection(query.selection, result.board);
  const view = buildBoardView(result.board, selection, {
    focusResourceId: query.focusResourceId,
    now,
  });
  const panelResult = await loadPanel(
    selection,
    result.board,
    { accessToken: session.accessToken },
    {
      focusResourceId: query.focusResourceId,
      now,
    },
  );
  if (panelResult.kind === 'unauthenticated') redirect(loginRedirect(requested, true));
  const note = parseBoardNote(params, selection);
  const panel = panelWithNotice(panelResult, note, result.board);
  // O endereço do estado desenhado, com o aviso: o foco sabe se esta é a página que a mutação
  // pediu (`href` da action) ou a resposta intermediária da própria action.
  const stateHref = note
    ? noteHref(boardHref(query.date, selection), note)
    : boardHref(query.date, selection, query.focusResourceId);
  const user = shellUser ?? { name: session.name ?? 'Sua conta', role: session.role };
  // Um limite de Suspense novo a cada resposta (não só a cada URL): um refresh da mesma URL também
  // travava a transição quando reaproveitava o limite.
  const regionKey = `${boardHref(query.date, selection, query.focusResourceId)}#${result.fetchedAt}`;
  // A proposta do mapa sem novo slot na URL: a seleção `new` reconciliada, ou a janela que o
  // painel de novo slot sugere sem seleção (desktop): o mapa e o formulário sempre concordam.
  const proposal: LiveProposalProps = {
    fallback:
      selection.kind === 'new'
        ? selection
        : selection.kind === 'none' && panel.kind === 'new' && panel.resourceId
          ? { kind: 'new', resourceId: panel.resourceId, start: panel.start, end: panel.end }
          : null,
    now: now.toISOString(),
    rendered: rawTimes(params),
  };

  return (
    <AdminFeedbackProvider selectionKey={selectionKey(selection)} stateHref={stateHref}>
      <NoteCleanup token={regionKey} />
      <AdminLiveUpdates />
      <div className="flex flex-1 flex-col leading-[normal]">
        {/* Ordem no DOM: as duas faixas primeiro, os dados depois (cada par só aparece no seu
          breakpoint). Faixas no começo da linha do payload RSC; só a região com chave pode chegar
          depois. */}
        {/* Celular, topo (MobileAdminSlots.dc.html:37-43) */}
        <header className="flex shrink-0 flex-col gap-1.5 bg-navy px-3 pt-2.5 pb-5 text-white md:hidden">
          <Link
            href="/reservations"
            className="inline-flex min-h-11 items-center gap-1 self-start px-2 text-sm text-link-light no-underline hover:text-white"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M15 6l-6 6 6 6" />
            </svg>
            Reservas
          </Link>
          <div className="flex items-end justify-between gap-2.5 px-2">
            <div className="flex flex-col gap-0.5">
              <h1 className="m-0 text-[28px] font-semibold tracking-[-0.025em]">Slots</h1>
              <span className="text-sm text-link-light">
                {formatDayCompact(noonInSaoPaulo(query.date).toISOString())}. Toque num slot para
                agir.
              </span>
            </div>
            <span className="rounded-chip bg-white/12 px-2.5 py-[5px] text-xs">
              {user.name}, {roleLabel(user.role).toLocaleLowerCase('pt-BR')}
            </span>
          </div>
        </header>

        {/* Desktop, faixa navy (AdminSlots.dc.html:62-73) */}
        <section className="hidden shrink-0 flex-col gap-2.5 bg-navy px-12 pt-9 pb-[104px] text-white md:flex">
          <span className="text-sm text-link-light md:mx-auto md:w-full md:max-w-[1144px]">
            Clique num horário vazio para abrir um slot, ou num slot para ver pedidos e reservas.
          </span>
          <div className="flex max-w-[1144px] flex-wrap items-end justify-between gap-4 md:mx-auto md:w-full">
            <h1 className="m-0 text-[38px] leading-[1.05] font-semibold tracking-[-0.025em]">
              Slots de {listDayTitle(query.date)}
            </h1>
            <DayNav
              date={query.date}
              selection={selection}
              focusResourceId={query.focusResourceId}
            />
          </div>
        </section>

        {/* Celular, dados (MobileAdminSlots.dc.html:44-78) */}
        <div className="flex flex-1 flex-col md:hidden">
          <Suspense key={regionKey} fallback={<MobileRegionSkeleton />}>
            <MobileData view={view} panel={panel} selection={selection} stateHref={stateHref} />
          </Suspense>
        </div>

        {/* Desktop, dados (AdminSlots.dc.html:74-206) */}
        <div className="-mt-[72px] box-border hidden max-w-[1240px] flex-wrap items-start gap-6 px-12 pb-10 md:mx-auto md:flex md:w-full">
          <Suspense key={regionKey} fallback={<BoardRegionSkeleton />}>
            <DesktopData
              view={view}
              panel={panel}
              selection={selection}
              stateHref={stateHref}
              proposal={proposal}
            />
          </Suspense>
        </div>
      </div>
    </AdminFeedbackProvider>
  );
}

// As regiões de dados são componentes async de propósito (não esperam nada): o RSC manda cada uma
// numa linha própria do payload, como na listagem.

/** Desktop: mapa e lista à esquerda, o painel da seleção à direita (AdminSlots.dc.html:74-206). */
async function DesktopData({
  view,
  panel,
  selection,
  stateHref,
  proposal,
}: RegionProps & { proposal: LiveProposalProps }) {
  return (
    <>
      <div id={BOARD_COLUMN_ID} className="flex min-w-0 flex-[3_1_520px] flex-col gap-5">
        <SlotBoard view={view} proposal={proposal} />
        {view.focus && <SlotList focus={view.focus} dayShort={view.dayShort} />}
      </div>
      {/* Painel contextual: novo slot, livre, pendente, reserva, só leitura (AdminSlots :126-205). */}
      {/* Sem aria-live: a região remonta a cada resposta e o foco no título já anuncia o painel. */}
      <aside
        id={PANEL_CONTAINER_ID}
        aria-label="Detalhes da seleção"
        className="min-w-0 flex-[2_1_320px] drop-shadow-ticket"
      >
        <Panel model={panel} variant="aside" />
        <PanelFocus
          selectionKey={selectionKey(selection)}
          stateHref={stateHref}
          targetId={PANEL_HEADING_ID.aside}
          containerId={PANEL_CONTAINER_ID}
          feedbackIds={[feedbackId('aside'), noticeId('aside'), 'aside-ns-err']}
        />
        {/* Pedido do usuário (sem protótipo): no desktop empilhado, a seta leva ao painel. */}
        <ScrollToPanel
          selectionKey={selectionKey(selection)}
          panelId={PANEL_CONTAINER_ID}
          aboveId={BOARD_COLUMN_ID}
          headingId={PANEL_HEADING_ID.aside}
          label={panel.kind === 'new' ? 'Ver novo slot' : 'Ver detalhes do slot'}
        />
      </aside>
    </>
  );
}

type RegionProps = {
  view: BoardView;
  panel: PanelModel;
  selection: BoardSelection;
  stateHref: string;
};

/** O <aside> do painel: `PanelFocus` sabe se o foco estava dentro dele antes de remontar. */
const PANEL_CONTAINER_ID = 'selection-panel';
/** A coluna do mapa e da lista: a seta sabe por ela se o painel quebrou para baixo. */
const BOARD_COLUMN_ID = 'board-column';

/**
 * Celular: chips de recurso, resumo com a mini trilha, cartões e o "Novo slot" fixo
 * (MobileAdminSlots.dc.html:44-78). A folha do slot ou do novo slot abre por cima quando há
 * seleção (:80-161); fechar volta ao dia, com o mesmo recurso em foco.
 */
async function MobileData({ view, panel, selection, stateHref }: RegionProps) {
  return (
    <>
      <PanelSheet
        open={selection.kind !== 'none'}
        closeHref={boardHref(view.date, { kind: 'none' }, view.focus?.resourceId ?? null)}
        stateHref={stateHref}
      >
        <Panel model={panel} variant="sheet" />
      </PanelSheet>
      <ResourceChips chips={view.chips} />
      {view.focus && (
        <>
          <div className="flex flex-col gap-2.5 px-4 pt-1 pb-[100px]">
            <MobileBoardSummary focus={view.focus} />
            <MobileSlotList focus={view.focus} />
          </div>
          <div className="mobile-cta-veil fixed inset-x-0 bottom-0 z-10 px-4 pt-4 pb-[22px]">
            <PushButton
              href={view.focus.newHref}
              aria-haspopup="dialog"
              className="flex h-[54px] w-full cursor-pointer items-center justify-center gap-2 rounded-card border-0 bg-navy font-semibold text-white shadow-mobile-cta hover:bg-navy-hover"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              Novo slot
            </PushButton>
          </div>
        </>
      )}
    </>
  );
}
