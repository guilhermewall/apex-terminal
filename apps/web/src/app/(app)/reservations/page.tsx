import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { LiveIndicator, LiveUpdates } from '@/components/realtime/live-updates';
import { ListEmpty } from '@/components/reservations/list/list-empty';
import { ListCardsSkeleton, ListTableSkeleton } from '@/components/reservations/list/list-skeleton';
import {
  DesktopPagination,
  MobilePagination,
} from '@/components/reservations/list/list-pagination';
import { MobileNewReservation } from '@/components/reservations/list/mobile-new-reservation';
import { ReservationCards } from '@/components/reservations/list/reservation-cards';
import { ReservationsTable } from '@/components/reservations/list/reservations-table';
import { KeepLastData, NetworkBannerSlot } from '@/components/reservations/list/stale-data';
import { MobileHeader } from '@/components/shell/mobile-header';
import { NewReservationAction } from '@/components/shell/new-reservation-action';
import { getShellUser } from '@/lib/auth/current-user';
import { loginRedirect } from '@/lib/auth/middleware-decision';
import { requireRole } from '@/lib/auth/require-role';
import { saoPauloToday } from '@/lib/format/datetime';
import { loadReservationsList } from '@/lib/reservations/list-data';
import {
  addDays,
  clampPage,
  invalidParamsFallback,
  LIST_PATH,
  listHref,
  parseListParams,
  type ListState,
  type RawSearchParams,
  weekOf,
} from '@/lib/reservations/list-query';
import { dayStripLabel, listDayTitle } from '@/lib/reservations/list-row';
import { DayPicker, ReservationsFilters, WeekStrip } from './filters';

export const metadata: Metadata = { title: 'Reservas' };

/**
 * Listagem de reservas (Reservations.dc.html no desktop, MobileList.dc.html no celular). Server
 * Component: lê os filtros da URL (inválido cai no padrão), busca na API sem cache e entrega as
 * duas composições; o CSS escolhe uma pelo breakpoint md, o mesmo do menu lateral.
 *
 * Altura de linha `normal` nas duas composições, como no protótipo (o 1.5 do Tailwind deixaria
 * linhas e cabeçalho da tabela mais altos).
 *
 * Falha de rede não derruba a tela: a página renderiza com `status="error"` e <KeepLastData>
 * mantém os dados anteriores com o banner, só quando a falha é da mesma URL (um refresh); falhar ao
 * abrir outro dia ou filtro mostra o banner sem dados.
 *
 * Só a região de dados (banner, tabela/cartões e paginação) fica num <Suspense> com chave nova a
 * cada resposta: a faixa, os filtros e o campo de data continuam montados e com foco durante a
 * troca, como no estado `carregando` do protótipo. O limite novo é também o que destrava a
 * navegação no build de produção: sem ele a transição do App Router (troca de filtro, de dia, ou
 * um refresh da mesma URL) às vezes nunca terminava, porque o React 19.2 do Next 15.5 ficava
 * suspenso em linhas do payload RSC que já tinham chegado.
 *
 * Token recusado pela API vai para o login "expirado" (o banner âmbar desta tela só faz sentido
 * com sessão renovável em segundo plano (o middleware renova no pedido do ticket do SSE).
 *
 * Tempo real: <LiveUpdates match="all"> envolve tudo e relê a página quando uma reserva
 * ou um slot muda; o indicador das faixas (<LiveIndicator>) mostra o estado da conexão.
 */
export default async function ReservationsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const session = await requireRole(['ADMIN', 'AGENT', 'VIEWER'], LIST_PATH);
  const today = saoPauloToday(new Date());
  const state = parseListParams(await searchParams, today);
  const [shellUser, result] = await Promise.all([
    getShellUser(),
    loadReservationsList(state, session.accessToken),
  ]);

  if (result.kind === 'unauthenticated') redirect(loginRedirect(listHref(state), true));
  if (result.kind === 'invalid') {
    // A API recusou os filtros (ex.: combinação que o contrato do front não pega): listagem
    // padrão. Se nem a padrão passa, é erro de verdade e vai para o error.tsx.
    const fallback = invalidParamsFallback(state, today);
    if (fallback === null) throw new Error('A API recusou os parâmetros padrão da listagem.');
    redirect(fallback);
  }
  if (result.kind === 'ok') {
    const target = clampPage(state.page, result.meta.totalPages);
    if (target !== null) redirect(listHref({ ...state, page: target }));
  }

  const user = shellUser ?? { name: session.name ?? 'Sua conta', role: session.role };
  const data = result.kind === 'ok' ? result : null;
  const counts = data?.counts;
  const days = weekOf(state.date).map((date) => ({ date, ...dayStripLabel(date) }));
  const view = listHref(state);
  // Um limite de Suspense novo a cada resposta (não só a cada URL): o "Tentar novamente" e outros
  // refresh da mesma URL também travavam a transição quando reaproveitavam o limite.
  const regionKey = `${view}#${data?.fetchedAt ?? new Date().toISOString()}`;

  return (
    // Tempo real fora do <Suspense key> e do <KeepLastData>: a conexão sobrevive às navegações de
    // filtro e de dia, e as duas faixas (celular e desktop) usam a mesma.
    <LiveUpdates match="all">
      <KeepLastData
        view={view}
        status={data ? 'ok' : 'error'}
        {...(data && { fetchedAt: data.fetchedAt })}
      >
        {/* Ordem no DOM: as duas faixas primeiro, os dados depois (cada par só aparece no seu
          breakpoint, então visualmente é faixa + dados). Assim faixas e filtros cabem no começo da
          linha do payload RSC e chegam junto com ela; só a região de dados, que fica num limite de
          Suspense novo a cada resposta (`regionKey`), pode chegar depois. */}
        {/* Celular, faixa (MobileList.dc.html:20-39) */}
        <div className="flex shrink-0 flex-col leading-[normal] md:hidden">
          <MobileHeader user={user} className="pb-[58px]">
            <div className="flex items-end justify-between gap-3">
              <h1 className="m-0 text-[30px] leading-[1.05] font-semibold tracking-[-0.025em]">
                Reservas
              </h1>
              {data && <LiveIndicator compact at={data.fetchedAt} className="pb-[3px]" />}
            </div>
          </MobileHeader>
          <WeekStrip days={days} selected={state.date} />
          <ReservationsFilters
            variant="mobile"
            {...(counts && { counts })}
            {...(state.status && { status: state.status })}
          />
        </div>

        {/* Desktop, faixa navy (Reservations.dc.html:45-66) */}
        <section className="hidden shrink-0 flex-col gap-6 bg-navy px-12 pt-9 pb-[104px] leading-[normal] text-white md:flex">
          <div className="flex max-w-[1144px] flex-wrap items-end justify-between gap-5 md:mx-auto md:w-full">
            <div className="flex flex-col gap-2.5">
              {data && <LiveIndicator at={data.fetchedAt} />}
              <h1 className="m-0 text-[38px] leading-[1.05] font-semibold tracking-[-0.025em]">
                Reservas de {listDayTitle(state.date)}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <DayPicker
                date={state.date}
                prevHref={listHref({ ...state, date: addDays(state.date, -1), page: 1 })}
                nextHref={listHref({ ...state, date: addDays(state.date, 1), page: 1 })}
              />
              <NewReservationAction role={user.role} />
            </div>
          </div>
          <div className="md:mx-auto md:w-full md:max-w-[1144px]">
            <ReservationsFilters
              variant="band"
              {...(counts && { counts })}
              {...(state.status && { status: state.status })}
            />
          </div>
        </section>

        {/* Celular, dados (MobileList.dc.html:40-56) */}
        <div className="flex flex-1 flex-col leading-[normal] md:hidden">
          <div className="flex flex-col gap-2.5 px-4 pb-[104px]">
            <Suspense key={regionKey} fallback={<ListCardsSkeleton />}>
              <MobileData data={data} state={state} />
            </Suspense>
          </div>
          <MobileNewReservation role={user.role} />
        </div>

        {/* Desktop, dados (Reservations.dc.html:67-125) */}
        <div className="-mt-[72px] hidden max-w-[1240px] flex-1 flex-col gap-5 px-12 pb-10 leading-[normal] md:mx-auto md:flex md:w-full">
          <Suspense key={regionKey} fallback={<ListTableSkeleton />}>
            <DesktopData data={data} state={state} />
          </Suspense>
        </div>
      </KeepLastData>
    </LiveUpdates>
  );
}

type LoadedList = Extract<Awaited<ReturnType<typeof loadReservationsList>>, { kind: 'ok' }>;
type DataProps = { data: LoadedList | null; state: ListState };

// As regiões de dados são componentes async de propósito (não esperam nada): o RSC manda cada uma
// numa linha própria do payload, então a linha da página fica pequena, com as faixas e os limites de
// Suspense dentro dela. O que pode chegar depois fica só dentro do limite de Suspense novo a cada resposta (`regionKey`).

/** Celular: banner, cartões e paginação (MobileList.dc.html:40-52). */
async function MobileData({ data, state }: DataProps) {
  return (
    <>
      <NetworkBannerSlot />
      {data &&
        (data.rows.length > 0 ? (
          <>
            <ReservationCards rows={data.rows} />
            <MobilePagination state={state} meta={data.meta} />
          </>
        ) : (
          <div className="rounded-card bg-surface shadow-list-card">
            <ListEmpty state={state} />
          </div>
        ))}
    </>
  );
}

/** Desktop: banner e o card da tabela com a paginação (Reservations.dc.html:67-125). */
async function DesktopData({ data, state }: DataProps) {
  return (
    <>
      <NetworkBannerSlot />
      {data && (
        <div className="overflow-hidden rounded-modal-sm bg-surface shadow-floating">
          {data.rows.length > 0 ? (
            <ReservationsTable rows={data.rows} />
          ) : (
            <ListEmpty state={state} />
          )}
          {data.meta.total > 0 && <DesktopPagination state={state} meta={data.meta} />}
        </div>
      )}
    </>
  );
}
