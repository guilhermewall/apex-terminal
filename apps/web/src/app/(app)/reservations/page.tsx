import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { ListEmpty } from '@/components/reservations/list/list-empty';
import {
  DesktopPagination,
  MobilePagination,
} from '@/components/reservations/list/list-pagination';
import { LiveStatus } from '@/components/reservations/list/live-status';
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
  LIST_PATH,
  listHref,
  parseListParams,
  type RawSearchParams,
  weekOf,
} from '@/lib/reservations/list-query';
import { dayStripLabel, listDayTitle } from '@/lib/reservations/list-row';
import { DayPicker, ReservationsFilters, WeekStrip } from './filters';
import ReservationsLoading from './loading';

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
 * mantém os dados anteriores com o banner. Token recusado pela API vai para o login "expirado"
 * (o banner âmbar desta tela só faz sentido com SSE, no Plano 4).
 */
export default async function ReservationsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const session = await requireRole(['ADMIN', 'AGENT', 'VIEWER'], LIST_PATH);
  const state = parseListParams(await searchParams, saoPauloToday(new Date()));
  const [shellUser, result] = await Promise.all([
    getShellUser(),
    loadReservationsList(state, session.accessToken),
  ]);

  if (result.kind === 'unauthenticated') redirect(loginRedirect(listHref(state), true));
  if (result.kind === 'ok') {
    const target = clampPage(state.page, result.meta.totalPages);
    if (target !== null) redirect(listHref({ ...state, page: target }));
  }

  const user = shellUser ?? { name: session.name ?? 'Sua conta', role: session.role };
  const data = result.kind === 'ok' ? result : null;
  const counts = data?.counts;
  const days = weekOf(state.date).map((date) => ({ date, ...dayStripLabel(date) }));

  return (
    <KeepLastData status={data ? 'ok' : 'error'} {...(data && { fetchedAt: data.fetchedAt })}>
      {/* Um limite de Suspense novo por URL. Sem ele, ao trocar filtro, dia ou página no build de
          produção a transição do App Router às vezes nunca terminava (a URL não mudava): o React
          19.2 do Next 15.5 suspendia em linhas do payload RSC e não voltava ao que já estava na tela.
          Com um limite novo a transição pode concluir. */}
      <Suspense key={listHref(state)} fallback={<ReservationsLoading />}>
        {/* Celular (MobileList.dc.html) */}
        <div className="flex flex-1 flex-col leading-[normal] md:hidden">
          <MobileHeader user={user} className="pb-[58px]">
            <div className="flex items-end justify-between gap-3">
              <h1 className="m-0 text-[30px] leading-[1.05] font-semibold tracking-[-0.025em]">
                Reservas
              </h1>
              {data && <LiveStatus compact at={data.fetchedAt} className="pb-[3px]" />}
            </div>
          </MobileHeader>
          <WeekStrip days={days} selected={state.date} />
          <ReservationsFilters
            variant="mobile"
            {...(counts && { counts })}
            {...(state.status && { status: state.status })}
          />
          <div className="flex flex-col gap-2.5 px-4 pb-[104px]">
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
          </div>
          <MobileNewReservation role={user.role} />
        </div>

        {/* Desktop (Reservations.dc.html:45-125) */}
        <div className="hidden flex-1 flex-col leading-[normal] md:flex">
          <section className="flex flex-col gap-6 bg-navy px-12 pt-9 pb-[104px] text-white">
            <div className="flex max-w-[1144px] flex-wrap items-end justify-between gap-5">
              <div className="flex flex-col gap-2.5">
                {data && <LiveStatus at={data.fetchedAt} />}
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
            <ReservationsFilters
              variant="band"
              {...(counts && { counts })}
              {...(state.status && { status: state.status })}
            />
          </section>
          <div className="-mt-[72px] flex max-w-[1240px] flex-col gap-5 px-12 pb-10">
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
          </div>
        </div>
      </Suspense>
    </KeepLastData>
  );
}
