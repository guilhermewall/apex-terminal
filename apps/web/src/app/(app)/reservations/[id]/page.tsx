import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { HistoryTimeline } from '@/components/reservations/history-timeline';
import { ResourceIcon } from '@/components/reservations/resource-icon';
import { ResourcePhoto, type ResourcePhotoData } from '@/components/reservations/resource-photo';
import { StatusBadge } from '@/components/reservations/status-badge';
import { TicketCard } from '@/components/reservations/ticket-card';
import type { ShellUser } from '@/components/shell/user-identity';
import { UserMenu } from '@/components/shell/user-menu';
import { cx } from '@/components/ui/cx';
import { getShellUser } from '@/lib/auth/current-user';
import { loginRedirect } from '@/lib/auth/middleware-decision';
import { requireRole } from '@/lib/auth/require-role';
import {
  cancelDialogCopy,
  type DetailView,
  type HistoryItem,
  readOnlyNote,
  reservationPath,
  toDetailView,
  toHistoryItems,
} from '@/lib/reservations/detail';
import { getReservation, getReservationHistory } from '@/lib/reservations/detail-data';
import { resolveResourcePhoto } from '@/lib/resources/photo';
import {
  ActionBar,
  ActionFeedback,
  BlockedNotes,
  DetailActionsProvider,
  DetailLiveUpdates,
} from './detail-actions';
import { FreshRegion } from './fresh-region';
import ReservationDetailLoading from './loading';

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const result = await getReservation((await params).id);
  return {
    title: result.kind === 'ok' ? `Reserva ${result.reservation.code}` : 'Reserva não encontrada',
  };
}

/**
 * Detalhe da reserva (Detail.dc.html no desktop, MobileDetail.dc.html no celular). Server
 * Component: a reserva (`getReservation`, com `cache()`, a mesma chamada do `generateMetadata`) e
 * o histórico vêm da API com o token; só a faixa de ações e o diálogo são client.
 *
 * As duas composições vão no HTML e o CSS escolhe pelo breakpoint md, como na listagem. As ações
 * são Server Actions que revalidam este caminho: a resposta já traz a tela nova (status, botões e
 * histórico), sem navegação RSC. O provedor das ações envolve as duas composições e guarda o banner
 * do resultado, que sobrevive à releitura. Tempo real: <DetailLiveUpdates> relê quando
 * esta reserva muda por outra pessoa, sem indicador.
 */
export default async function ReservationDetailPage({ params }: Params) {
  const { id } = await params;
  const path = reservationPath(id);
  const session = await requireRole(['ADMIN', 'AGENT', 'VIEWER'], path);
  const [result, history, shellUser] = await Promise.all([
    getReservation(id),
    getReservationHistory(id),
    getShellUser(),
  ]);
  if (result.kind === 'not-found') notFound();
  if (result.kind === 'unauthenticated') redirect(loginRedirect(path, true));

  const { reservation } = result;
  const view = toDetailView(reservation);
  const items = history ? toHistoryItems(history) : null;
  const photo = resolveResourcePhoto(reservation.resource, 'strip');
  const note = readOnlyNote(session.role, reservation.status);
  const user = shellUser ?? { name: session.name ?? 'Sua conta', role: session.role };

  const serverNow = new Date().toISOString();
  const content: ContentProps = { view, items, photo, note, user };

  return (
    <DetailActionsProvider
      key={reservation.id}
      serverNow={serverNow}
      target={{
        id: reservation.id,
        code: reservation.code,
        role: session.role,
        status: reservation.status,
        isExpired: reservation.isExpired,
        slot: { startsAt: reservation.slot.startsAt, endsAt: reservation.slot.endsAt },
        dialog: cancelDialogCopy(reservation),
      }}
    >
      <DetailLiveUpdates />
      {/* Limite novo a cada resposta (o remédio da listagem, ver reservations/page.tsx): sem ele, a
          releitura que vem na resposta de uma Server Action (revalidatePath) às vezes nunca era
          aplicada no build de produção. O banner e o diálogo moram no provedor, fora do limite. */}
      <FreshRegion
        regionKey={`${reservation.id}#${serverNow}`}
        fallback={<ReservationDetailLoading />}
      >
        <MobileDetail {...content} />
        <DesktopDetail {...content} />
      </FreshRegion>
    </DetailActionsProvider>
  );
}

type ContentProps = {
  view: DetailView;
  items: HistoryItem[] | null;
  photo: ResourcePhotoData;
  note: string | null;
  user: ShellUser;
};

// As duas composições são componentes async de propósito (não esperam nada): o RSC manda cada uma
// numa linha própria do payload, e a linha da página fica pequena, com o limite dentro dela.

/** Celular (MobileDetail.dc.html). */
async function MobileDetail({ view, items, photo, note, user }: ContentProps) {
  return (
    <div className="flex min-h-dvh flex-col leading-[normal] md:hidden">
      <div className="flex flex-1 flex-col">
        <div className="relative shrink-0">
          <ResourcePhoto photo={photo} variant="strip" priority />
          <Link
            href="/reservations"
            aria-label="Voltar"
            className="absolute top-3.5 left-3.5 flex size-11 items-center justify-center rounded-full bg-surface text-ink shadow-photo-button"
          >
            <ChevronLeft size={20} />
          </Link>
          {/* Pílula a 18px do topo (MobileDetail:30), centrada no alvo de 44px. */}
          <div className="absolute top-[9px] right-3.5">
            <UserMenu user={user} trigger="pill" />
          </div>
        </div>
        <TicketCard
          aria-label="Cartão da reserva"
          orientation="horizontal"
          shadow="float"
          className="mx-4 -mt-12"
          head={<MobileTicketHead view={view} />}
          stub={<MobileTicketStub view={view} />}
        />
        <div className="flex flex-col gap-3.5 px-4 pt-4 pb-5">
          <ActionFeedback />
          {note && (
            <p className="m-0 rounded-input-mobile bg-tint px-3.5 py-3 text-sm leading-[1.45] text-status-confirmed-fg">
              {note}
            </p>
          )}
          <BlockedNotes variant="mobile" />
          <MobileSection>
            <SectionTitle
              className="text-[17px]"
              help="text-[13px]"
              gap="gap-0.5"
              title="Passageiro principal"
            />
            <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3">
              <MobileItem label="Nome" className="col-span-full">
                {view.passenger.name}
              </MobileItem>
              <MobileItem label="Documento" mono>
                {view.passenger.document}
              </MobileItem>
              <MobileItem label="Aeronave" mono>
                {view.passenger.aircraft}
              </MobileItem>
            </dl>
          </MobileSection>
          <MobileSection>
            <h2 className="m-0 text-[17px] font-semibold">Histórico</h2>
            <HistoryTimeline items={items} variant="mobile" />
          </MobileSection>
        </div>
      </div>
      <ActionBar variant="mobile" />
    </div>
  );
}

/** Desktop (Detail.dc.html:40-98). */
async function DesktopDetail({ view, items, photo, note }: ContentProps) {
  return (
    <div className="hidden max-w-[1240px] flex-col gap-6 px-12 pt-8 pb-12 leading-[normal] md:mx-auto md:flex md:w-full">
      <Link
        href="/reservations"
        className="inline-flex min-h-8 items-center gap-1.5 self-start text-sm text-ink-secondary no-underline hover:text-navy-hover"
      >
        <ChevronLeft size={16} />
        Reservas
      </Link>
      <ActionFeedback />
      <div className="flex flex-col">
        <ResourcePhoto photo={photo} variant="strip" priority />
        {/* Bases do protótipo em content-box (380/220 + 30 de cada lado): o canhoto desce
      quando o próprio cartão tem menos de 720px. */}
        <TicketCard
          aria-label="Cartão da reserva"
          orientation="vertical"
          responsive
          breakpoint={720}
          shadow="float"
          className="mx-7 -mt-[72px]"
          headClassName="@min-[720px]:flex-[3_1_440px]"
          stubClassName="@min-[720px]:flex-[1_1_280px]"
          head={<DesktopTicketHead view={view} />}
          stub={<DesktopTicketStub view={view} />}
        />
      </div>
      <ActionBar variant="desktop" />
      {note && (
        <p className="m-0 rounded-input bg-tint px-4 py-3 text-sm text-status-confirmed-fg">
          {note}
        </p>
      )}
      {/* Bases 478/378: as 420/320 do protótipo em content-box + respiros 28 e borda 1. */}
      <div className="flex flex-wrap items-start gap-6">
        <section className="flex min-w-0 flex-[3_1_478px] flex-col gap-[18px] rounded-card border border-border bg-surface px-7 py-6">
          <SectionTitle
            className="text-xl"
            help="text-sm"
            gap="gap-1"
            title="Passageiro principal"
          />
          <dl className="m-0 grid grid-cols-2 gap-x-7 gap-y-[18px]">
            <DesktopItem label="Nome">{view.passenger.name}</DesktopItem>
            <DesktopItem label="Documento" mono>
              {view.passenger.document}
            </DesktopItem>
            <DesktopItem label="E-mail" className="[overflow-wrap:anywhere]">
              {view.passenger.email}
            </DesktopItem>
            <DesktopItem label="Aeronave" mono>
              {view.passenger.aircraft}
            </DesktopItem>
            <DesktopItem label="Criada por">{view.createdBy}</DesktopItem>
            <DesktopItem label="Observações" className="[overflow-wrap:anywhere]">
              {view.notes}
            </DesktopItem>
          </dl>
        </section>
        <section className="flex min-w-0 flex-[2_1_378px] flex-col gap-[18px] rounded-card border border-border bg-surface px-7 py-6">
          <h2 className="m-0 text-xl font-semibold">Histórico</h2>
          <HistoryTimeline items={items} variant="desktop" />
        </section>
      </div>
    </div>
  );
}

function ChevronLeft({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}

/** Seta latão entre início e fim (Detail.dc.html:50 72×16; MobileDetail.dc.html:39 40×14). */
function TimeArrow({ size }: { size: 'lg' | 'sm' }) {
  return size === 'lg' ? (
    <svg
      width="72"
      height="16"
      viewBox="0 0 72 16"
      fill="none"
      aria-hidden="true"
      className="@max-[459px]:w-12"
    >
      <path
        d="M2 8h64M60 3l6 5-6 5"
        className="stroke-brass"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ) : (
    <svg width="40" height="14" viewBox="0 0 40 14" fill="none" aria-hidden="true">
      <path
        d="M2 7h34M31 3l5 4-5 4"
        className="stroke-brass"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const TIME_CLASS = 'leading-none font-bold tracking-[-0.04em] text-navy tabular-nums';
/**
 * 52px como no protótipo. Com o cartão estreito (menos de 460px, janelas de 768 a ~850px) os dois
 * horários e a seta não cabem numa linha e o "Fim" desceria sozinho: 42px e seta de 48px cabem.
 */
const DESKTOP_TIME = 'text-[52px] @max-[459px]:text-[42px]';

function DesktopTicketHead({ view }: { view: DetailView }) {
  return (
    <div className="flex flex-col gap-3.5 px-[30px] py-[26px]">
      <div className="flex items-center gap-2.5 text-sm text-ink-secondary">
        <ResourceIcon type={view.resourceType} size={18} strokeWidth={1.7} className="text-navy" />
        {view.resourceLine}
      </div>
      <h1 className="m-0 text-[34px] font-semibold tracking-[-0.025em]">{view.resourceName}</h1>
      <div className="flex flex-wrap items-center gap-[18px]">
        <div className="flex flex-col">
          <span className="text-[13px] text-ink-secondary">Início</span>
          <span className={cx(DESKTOP_TIME, TIME_CLASS)}>{view.start}</span>
        </div>
        <TimeArrow size="lg" />
        <div className="flex flex-col">
          <span className="text-[13px] text-ink-secondary">Fim</span>
          <span className={cx(DESKTOP_TIME, TIME_CLASS)}>{view.end}</span>
        </div>
      </div>
      <span className="text-[15px] text-ink-tertiary">{view.dateFull}</span>
    </div>
  );
}

function DesktopTicketStub({ view }: { view: DetailView }) {
  return (
    <div className="flex flex-1 flex-col justify-center gap-4 px-[30px] py-[26px]">
      <div className="flex flex-col gap-1">
        <span className="text-[13px] text-ink-secondary">Pessoas</span>
        <span className="text-[22px] font-semibold tabular-nums">
          {view.people.value}
          {view.people.of && (
            <>
              {' '}
              <span className="text-sm font-normal text-ink-secondary">{view.people.of}</span>
            </>
          )}
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-[13px] text-ink-secondary">Código</span>
        <span className="font-mono text-[22px] font-medium">{view.code}</span>
      </div>
      <div className="flex flex-col items-start gap-1.5">
        <span className="text-[13px] text-ink-secondary">Status</span>
        <StatusBadge status={view.status} size="lg" />
      </div>
    </div>
  );
}

function MobileTicketHead({ view }: { view: DetailView }) {
  return (
    <div className="flex flex-col gap-2 px-5 pt-[18px] pb-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] text-ink-secondary">{view.resourceLine}</span>
        <StatusBadge status={view.status} size="sm" />
      </div>
      <h1 className="m-0 text-[26px] font-semibold tracking-[-0.02em]">{view.resourceName}</h1>
      <div className="flex items-center gap-3">
        <span className={cx('text-[38px]', TIME_CLASS)}>
          <span className="sr-only">Início </span>
          {view.start}
        </span>
        <TimeArrow size="sm" />
        <span className={cx('text-[38px]', TIME_CLASS)}>
          <span className="sr-only">Fim </span>
          {view.end}
        </span>
      </div>
    </div>
  );
}

function MobileTicketStub({ view }: { view: DetailView }) {
  return (
    <div className="flex justify-between gap-3 px-5 pt-3.5 pb-[18px] text-sm">
      <div className="flex flex-col gap-0.5">
        <span className="text-xs text-ink-secondary">Data</span>
        <span>{view.dateCompact}</span>
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-xs text-ink-secondary">Pessoas</span>
        <span>
          {view.people.value}
          {view.people.of && ` ${view.people.of}`}
        </span>
      </div>
      <div className="flex flex-col items-end gap-0.5">
        <span className="text-xs text-ink-secondary">Código</span>
        <span className="font-mono font-medium">{view.code}</span>
      </div>
    </div>
  );
}

/** "Passageiro principal" + a ajuda do v3.1 (desktop 20/14, gap 4; celular 17/13, gap 2). */
function SectionTitle({
  title,
  className,
  help,
  gap,
}: {
  title: string;
  className: string;
  help: string;
  gap: string;
}) {
  return (
    <div className={cx('flex flex-col', gap)}>
      <h2 className={cx('m-0 font-semibold', className)}>{title}</h2>
      <span className={cx('text-ink-secondary', help)}>
        Quem responde pela reserva: passageiro, tripulante ou operador.
      </span>
    </div>
  );
}

function DesktopItem({
  label,
  mono = false,
  className,
  children,
}: {
  label: string;
  mono?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-[13px] text-ink-secondary">{label}</dt>
      <dd className={cx('m-0', mono ? 'font-mono text-[15px]' : 'text-base', className)}>
        {children}
      </dd>
    </div>
  );
}

function MobileSection({ children }: { children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      {children}
    </section>
  );
}

function MobileItem({
  label,
  mono = false,
  className,
  children,
}: {
  label: string;
  mono?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cx('flex flex-col gap-[3px]', className)}>
      <dt className="text-xs text-ink-secondary">{label}</dt>
      <dd className={cx('m-0', mono ? 'font-mono text-sm' : 'text-[15px]')}>{children}</dd>
    </div>
  );
}
