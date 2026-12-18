import type { LocalDate } from '@apex/contracts';
import type { SessionUser } from '@/lib/auth/session';
import { formatTime } from '@/lib/format/datetime';
import type { PublicAvailability } from '@/lib/public/availability';
import { mobileUpdatedText, resultsDayText, resultTitle } from '@/lib/public/results';
import type { PublicSearch } from '@/lib/public/search';
import { AvailabilityError } from './availability-error';
import { DesktopResourceGroup, MobileResourceGroup } from './resource-group';

type Props = {
  /** `null`: a API não respondeu (R5); mostra o banner de rede no lugar dos grupos. */
  availability: PublicAvailability | null;
  search: PublicSearch;
  today: LocalDate;
  user: SessionUser | null;
};

const READ_ONLY = 'Seu acesso é só de leitura.';
const EMPTY = 'Nenhum recurso deste tipo no terminal.';

/**
 * Resultados da busca da Home, as duas composições trocadas pelo breakpoint md:
 * - desktop (Home.dc.html:133-209): `.wrap` com 72px no topo; título 38px, subtítulo 16px e
 *   "Atualizado às" verde (ponto com halo) na mesma linha; depois um grupo por tipo;
 * - celular (MobileHome.dc.html:62-114): 36px no topo e 32px entre os blocos; título 26px e, sob
 *   ele, "Qui, 17 dez, atualizado às 14:52".
 * Os grupos vazios já vêm fora (`getPublicAvailability`), então filtrar por tipo esconde os outros.
 * VIEWER vê os horários sem link e a nota de só leitura (spec 9).
 */
export function PublicResults({ availability, search, today, user }: Props) {
  const readOnly = user?.role === 'VIEWER';
  const groupProps = {
    date: search.date,
    today,
    period: search.period,
    people: search.people,
    user,
  };
  const groups = availability?.groups ?? [];

  return (
    <>
      <div
        data-results="desktop"
        className="mx-auto hidden max-w-[1240px] px-12 pt-[72px] pb-10 md:block"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 pb-8">
          <div className="flex flex-col gap-2">
            <h2 className="m-0 text-[38px] leading-[1.08] font-semibold tracking-[-0.025em]">
              {resultTitle(search.type, search.people, 'desktop')}
            </h2>
            <p className="m-0 text-base text-ink-secondary">
              {resultsDayText(search.date)} Toque num recurso para ver fotos e todos os horários.
            </p>
            {readOnly && <p className="m-0 text-sm text-ink-secondary">{READ_ONLY}</p>}
          </div>
          {availability && (
            <span className="inline-flex items-center gap-2 text-sm text-status-checked-in-fg">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full bg-status-checked-in-dot shadow-updated-halo"
              />
              Atualizado às {formatTime(availability.fetchedAt)}
            </span>
          )}
        </div>
        {!availability ? (
          <AvailabilityError />
        ) : groups.length === 0 ? (
          <p className="m-0 border-t border-border py-10 text-base text-ink-secondary">{EMPTY}</p>
        ) : (
          groups.map((group) => (
            <DesktopResourceGroup key={group.key} group={group} {...groupProps} />
          ))
        )}
      </div>

      <div data-results="mobile" className="flex flex-col gap-8 pt-9 pb-8 md:hidden">
        <div className="flex flex-col gap-1.5 px-4">
          <h2 className="m-0 text-[26px] leading-[1.1] font-semibold tracking-[-0.02em]">
            {resultTitle(search.type, search.people, 'mobile')}
          </h2>
          {availability && (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-status-checked-in-fg">
              <span
                aria-hidden="true"
                className="size-[7px] shrink-0 rounded-full bg-status-checked-in-dot"
              />
              {mobileUpdatedText(search.date, availability.fetchedAt)}
            </span>
          )}
          {readOnly && <p className="m-0 text-[13px] text-ink-secondary">{READ_ONLY}</p>}
        </div>
        {!availability ? (
          <div className="px-4">
            <AvailabilityError />
          </div>
        ) : groups.length === 0 ? (
          <p className="m-0 px-4 text-[15px] text-ink-secondary">{EMPTY}</p>
        ) : (
          groups.map((group) => (
            <MobileResourceGroup key={group.key} group={group} {...groupProps} />
          ))
        )}
      </div>
    </>
  );
}
