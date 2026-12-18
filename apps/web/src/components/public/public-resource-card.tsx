import type { LocalDate } from '@apex/contracts';
import Link from 'next/link';
import { capacityText } from '@/components/reservations/capacity-chip';
import { RESOURCE_ICON_PATHS, ResourceIcon } from '@/components/reservations/resource-icon';
import { ResourcePhoto } from '@/components/reservations/resource-photo';
import { Chip } from '@/components/ui/chip';
import { cx } from '@/components/ui/cx';
import type { SessionUser } from '@/lib/auth/session';
import type { PublicResourceCard as CardData } from '@/lib/public/availability';
import type { DayPeriod } from '@/lib/public/search';
import { bookingHref } from '@/lib/public/booking-href';
import {
  galleryHref,
  nextDayText,
  noTimesText,
  overCapacityText,
  type ResultsLayout,
  serviceSummary,
  splitTimes,
} from '@/lib/public/results';

type CardProps = {
  card: CardData;
  date: LocalDate;
  today: LocalDate;
  period: DayPeriod;
  people: number;
};

/**
 * Link esticado: o `<a class="rc">` do protótipo é o card inteiro, mas aqui os horários também são
 * links (para a reserva), e link dentro de link não vale. O nome é o link da galeria, e o
 * pseudo-elemento dele cobre o card todo, foto inclusa; os horários ficam por cima (z-10).
 */
const STRETCHED = "no-underline after:absolute after:inset-0 after:content-['']";

/** Chip de capacidade sobre a foto (`.cap`). Desktop: 13px com ícone de 15px (pessoas ou hangar). */
function DesktopCapacity({ resource }: { resource: CardData['resource'] }) {
  const text = capacityText(resource);
  if (!text) return null;
  const icon = resource.type === 'HANGAR' ? RESOURCE_ICON_PATHS.HANGAR : PEOPLE_PATH;
  return (
    <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-chip bg-surface px-2.5 py-1.5 text-[13px] font-medium text-navy shadow-chip">
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        aria-hidden="true"
      >
        <path d={icon} />
      </svg>
      {text}
    </span>
  );
}
const PEOPLE_PATH =
  'M17 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M10 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM21 20v-2a4 4 0 0 0-3-3.9M16 2.1a4 4 0 0 1 0 7.8';

/** Celular: o chip `photo` (12px, 5px 9px), sem ícone, como no MobileHome.dc.html:72. */
function MobileCapacity({ resource }: { resource: CardData['resource'] }) {
  const text = capacityText(resource);
  if (!text) return null;
  return (
    <Chip variant="photo" className="absolute top-2.5 left-2.5">
      {text}
    </Chip>
  );
}

const CHIP: Record<ResultsLayout, string> = {
  // `.tc` (Home.dc.html:31): 5px 10px, raio 8, 14px 600.
  desktop: 'rounded-lg px-2.5 py-[5px] text-sm',
  // `.tc` (MobileHome.dc.html:25): 4px 8px, raio 7, 13px 600.
  mobile: 'rounded-[7px] px-2 py-1 text-[13px]',
};

/**
 * Horários do card. Cada um leva ao destino de reserva (`bookingHref`: login com `next` para o
 * visitante, Nova reserva para AGENT e ADMIN); para VIEWER (`null`) vira texto. A área de toque
 * cresce 10px em cima e embaixo por um pseudo-elemento, sem mudar o desenho: o chip tem 25px no
 * celular (medido com a Geist) e cerca de 27px no desktop (14px com 5px de respiro), então o
 * alvo fica com 45px e uns 47px.
 */
function Times({
  card,
  layout,
  date,
  today,
  period,
  people,
  user,
}: CardProps & { layout: ResultsLayout; user: SessionUser | null }) {
  const { resource, times, nextDay } = card;
  const desktop = layout === 'desktop';
  const label = cx('text-[13px] text-ink-secondary', desktop && 'mr-0.5');

  if (times.length === 0) {
    const empty = noTimesText(date, today, period);
    return (
      <div className={cx('flex flex-wrap items-center', desktop ? 'gap-1.5' : 'gap-[5px]')}>
        {desktop ? (
          <>
            <span className="text-sm text-error">{empty}</span>
            {nextDay && <span className={label}>{nextDayText(nextDay)}</span>}
          </>
        ) : (
          <span className="text-[13px] text-error">{nextDay ? nextDayText(nextDay) : empty}</span>
        )}
      </div>
    );
  }

  const { shown, more } = splitTimes(times);
  const partySize = resource.capacity !== null ? people : null;
  const chip = cx('bg-tint font-semibold text-navy tabular-nums', CHIP[layout]);
  return (
    <div className={cx('flex flex-wrap items-center', desktop ? 'gap-1.5' : 'gap-[5px]')}>
      {desktop && <span className={label}>Livre às</span>}
      {shown.map(({ slotId, time }) => {
        const href = bookingHref(slotId, partySize, user);
        return href ? (
          <Link
            key={slotId}
            href={href}
            aria-label={`Reservar ${resource.name} às ${time}`}
            className={cx(
              chip,
              "relative z-10 no-underline before:absolute before:inset-x-0 before:-inset-y-2.5 before:content-['']",
            )}
          >
            {time}
          </Link>
        ) : (
          <span key={slotId} className={chip}>
            {time}
          </span>
        );
      })}
      {more && <span className={label}>{more}</span>}
    </div>
  );
}

/**
 * Card de recurso da Home.
 * - desktop (Home.dc.html:22-33 e 136-141): borda #E1E6EF, raio 16, foto 4:3 com o chip, corpo
 *   16px 18px 18px com respiro de 12, "Livre às" antes dos horários; sob o ponteiro, borda
 *   #9DB2D6 com sombra, e o nome em #123E86 (o `a:hover` global do protótipo vence o `.rc`);
 * - celular (MobileHome.dc.html:17-25 e 72): 244px no carrossel, sombra de 1px, corpo 12px 14px
 *   14px com respiro de 8.
 * Acima da capacidade (`overCapacity`): esmaecido (.55 no desktop, .5 no celular) com o aviso
 * "Comporta até N pessoas", e os horários continuam. O protótipo só mostra o aviso no desktop;
 * aqui ele também aparece no celular, porque só a opacidade não diz o motivo (design-tokens.md:
 * "opacidade .5–.6 + 'Comporta até N pessoas'").
 */
export function PublicResourceCard({
  layout,
  user,
  ...props
}: CardProps & { layout: ResultsLayout; user: SessionUser | null }) {
  const { card, date, people } = props;
  const { resource, photo, overCapacity } = card;
  const desktop = layout === 'desktop';
  const nameId = `${layout}-resource-${resource.id}`;

  return (
    <article
      aria-labelledby={nameId}
      className={cx(
        'group relative flex flex-col overflow-hidden rounded-card bg-surface text-ink',
        desktop
          ? 'border border-border hover:border-border-hover hover:shadow-resource-hover'
          : 'flex-[0_0_244px] snap-start shadow-list-card',
        overCapacity && (desktop ? 'opacity-55' : 'opacity-50'),
      )}
    >
      <ResourcePhoto variant="card" photo={photo}>
        {desktop ? <DesktopCapacity resource={resource} /> : <MobileCapacity resource={resource} />}
      </ResourcePhoto>
      <div
        className={cx(
          'flex flex-col',
          desktop ? 'gap-3 px-[18px] pt-4 pb-[18px]' : 'gap-2 px-3.5 pt-3 pb-3.5',
        )}
      >
        <div className={cx('flex flex-col', desktop ? 'gap-0.5' : 'gap-px')}>
          <Link
            id={nameId}
            href={galleryHref(resource.slug, date, people)}
            className={cx(
              STRETCHED,
              'font-semibold text-ink',
              desktop ? 'text-lg tracking-[-0.01em] group-hover:text-navy-hover' : 'text-base',
            )}
          >
            {resource.name}
          </Link>
          <span className={cx('text-ink-secondary', desktop ? 'text-sm' : 'text-[13px]')}>
            {resource.location}
          </span>
        </div>
        {overCapacity && resource.capacity !== null && (
          <span className="text-[13px] font-medium text-error">
            {overCapacityText(resource.capacity)}
          </span>
        )}
        <Times layout={layout} user={user} {...props} />
      </div>
    </article>
  );
}

/**
 * Serviço no celular (MobileHome.dc.html:30-31 e 108-112): linha com o ícone em caixa tint de
 * 52px e o resumo ("5 horários, a partir de 15:30"), sem os horários; a linha inteira leva à
 * galeria, onde se escolhe o horário. Sem horário no dia: o próximo, em vermelho.
 */
export function MobileServiceRow({ card, date, today, period, people }: CardProps) {
  const { resource, times, nextDay } = card;
  const summary = serviceSummary(times);
  return (
    <article className="relative flex items-center gap-3.5 rounded-button-mobile bg-surface p-3 text-ink shadow-list-card">
      <span className="flex size-[52px] shrink-0 items-center justify-center rounded-input-mobile bg-tint text-navy">
        <ResourceIcon type={resource.type} size={28} strokeWidth={1.5} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <Link
          href={galleryHref(resource.slug, date, people)}
          className={cx(STRETCHED, 'text-[15px] font-semibold text-ink')}
        >
          {resource.name}
        </Link>
        <span className={cx('text-[13px]', summary ? 'text-ink-secondary' : 'text-error')}>
          {summary ?? (nextDay ? nextDayText(nextDay) : noTimesText(date, today, period))}
        </span>
      </span>
    </article>
  );
}
