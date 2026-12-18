'use client';

import { localDate, type LocalDate, type ReservationStatus } from '@apex/contracts';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { STATUS_DOT_CLASS } from '@/components/reservations/status-badge';
import { cx } from '@/components/ui/cx';
import { type ListPatch, patchListSearch } from '@/lib/reservations/list-query';
import { STATUS_META } from '@/lib/reservations/status';

/**
 * Filtros da listagem. Não guardam estado: o valor atual vem da URL (lida pela página, no
 * servidor) e cada escolha só reescreve a URL com `router.replace`. A página renderiza de novo com
 * os dados do novo filtro; nenhum dado é buscado no navegador.
 */
function useListNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  return (patch: ListPatch) => {
    const query = patchListSearch(new URLSearchParams(search.toString()), patch).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
}

type StatusCounts = Partial<Record<ReservationStatus | 'ALL', number>>;

const TABS: Array<ReservationStatus | 'ALL'> = [
  'ALL',
  'PENDING',
  'CONFIRMED',
  'CHECKED_IN',
  'COMPLETED',
  'CANCELLED',
];

/**
 * Abas de status com a contagem do dia.
 * - `band` (Reservations.dc.html:62-66,167): sobre a faixa navy; a ativa é branca com texto navy,
 *   as outras translúcidas; ponto de 7px na cor do status. 42px de altura, alvo estendido a 44.
 * - `mobile` (MobileList.dc.html:35-39,91): faixa com rolagem horizontal sobre o fundo claro; a
 *   ativa é navy; 40px de altura, alvo estendido a 44.
 */
export function ReservationsFilters({
  variant,
  counts,
  status,
}: {
  variant: 'band' | 'mobile';
  counts?: StatusCounts;
  status?: ReservationStatus;
}) {
  const navigate = useListNavigation();
  const band = variant === 'band';
  return (
    <div
      role="group"
      aria-label="Filtrar por status"
      className={
        band
          ? 'flex flex-wrap gap-2'
          : 'scrollbar-none flex shrink-0 gap-1.5 overflow-x-auto px-4 pt-3.5 pb-3'
      }
    >
      {TABS.map((key) => {
        const on = key === (status ?? 'ALL');
        const label = key === 'ALL' ? 'Todas' : STATUS_META[key].label;
        const count = counts?.[key];
        return (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            onClick={() => navigate({ status: key === 'ALL' ? null : key })}
            className={cx(
              'relative inline-flex cursor-pointer items-center rounded-chip border text-[14px]',
              band
                ? 'min-h-[42px] gap-2 px-4 before:absolute before:inset-x-0 before:-inset-y-px'
                : 'min-h-10 shrink-0 gap-1.5 px-3.5 whitespace-nowrap before:absolute before:inset-x-0 before:-inset-y-0.5',
              band &&
                (on
                  ? 'border-surface bg-surface font-medium text-navy'
                  : 'border-white/22 bg-white/6 text-on-navy-subtle'),
              !band &&
                (on
                  ? 'border-navy bg-navy text-white'
                  : 'border-border-input bg-surface text-ink-tertiary'),
            )}
          >
            {band && key !== 'ALL' && (
              <span
                aria-hidden="true"
                className={cx('size-[7px] rounded-full', STATUS_DOT_CLASS[STATUS_META[key].tone])}
              />
            )}
            {label}
            {count !== undefined && (
              <span className={cx('tabular-nums', band ? 'font-semibold' : 'opacity-75')}>
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d={direction === 'left' ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'} />
    </svg>
  );
}

const ARROW =
  'relative flex size-10 items-center justify-center rounded-input text-white hover:bg-white/10 hover:text-white before:absolute before:-inset-0.5';

/**
 * Seletor de dia da faixa navy (Reservations.dc.html:53-58): ‹ campo de data ›, numa caixa
 * translúcida. As setas são links (o servidor já sabe o dia anterior e o próximo).
 */
export function DayPicker({
  date,
  prevHref,
  nextHref,
}: {
  date: LocalDate;
  prevHref: string;
  nextHref: string;
}) {
  const navigate = useListNavigation();
  // Rascunho do campo: pelo teclado o navegador entrega uma data válida a cada segmento digitado
  // (digitar "28" passa por 02/12), então teclado só navega no Enter ou ao sair do campo. Uma
  // escolha no calendário nativo (change sem tecla antes) navega na hora.
  const [draft, setDraft] = useState<string>(date);
  const [shown, setShown] = useState(date);
  if (shown !== date) {
    setShown(date);
    setDraft(date);
  }
  const typing = useRef(false);
  const commit = (value: string, fromPicker = false) => {
    typing.current = false;
    if (value === date) return;
    // "Limpar" do calendário nativo volta para hoje; apagar pelo teclado só desfaz a edição.
    if (value === '') {
      if (fromPicker) navigate({ date: null });
      else setDraft(date);
    } else if (localDate.safeParse(value).success) navigate({ date: value });
  };
  return (
    <div className="flex items-center gap-1 rounded-[14px] border border-white/14 bg-white/8 p-1">
      <Link href={prevHref} aria-label="Dia anterior" scroll={false} className={ARROW}>
        <Chevron direction="left" />
      </Link>
      <label htmlFor="list-day" className="sr-only">
        Data
      </label>
      <input
        id="list-day"
        type="date"
        value={draft}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit(event.currentTarget.value);
          } else if (event.key !== 'Tab' && event.key !== 'Escape') typing.current = true;
        }}
        onPointerDown={() => {
          typing.current = false;
        }}
        onChange={(event) => {
          const value = event.target.value;
          setDraft(value);
          if (!typing.current) commit(value, true);
        }}
        onBlur={(event) => {
          if (typing.current) commit(event.currentTarget.value);
        }}
        className="h-10 rounded-input border-0 bg-transparent px-2.5 text-[15px] text-white [color-scheme:dark]"
      />
      <Link href={nextHref} aria-label="Próximo dia" scroll={false} className={ARROW}>
        <Chevron direction="right" />
      </Link>
    </div>
  );
}

export type StripDay = { date: LocalDate; weekday: string; day: string; aria: string };

/**
 * Faixa de dias da semana do celular (MobileList.dc.html:30-34,87-88): card branco subindo −44px
 * sobre o header navy, 7 colunas; o dia escolhido é navy com anel latão.
 */
export function WeekStrip({ days, selected }: { days: StripDay[]; selected: LocalDate }) {
  const navigate = useListNavigation();
  return (
    <div
      role="group"
      aria-label="Escolher dia"
      className="relative mx-4 -mt-11 grid shrink-0 grid-cols-7 gap-0.5 rounded-modal-sm bg-surface p-2 shadow-day-strip"
    >
      {days.map((d) => {
        const on = d.date === selected;
        return (
          <button
            key={d.date}
            type="button"
            aria-pressed={on}
            aria-label={d.aria}
            onClick={() => navigate({ date: d.date })}
            className={cx(
              'flex min-h-[52px] cursor-pointer flex-col items-center justify-center gap-px rounded-button border-0',
              on ? 'bg-navy text-white shadow-day-selected' : 'bg-transparent text-ink',
            )}
          >
            <span className="text-[11px] opacity-80">{d.weekday}</span>
            <span className="text-[17px] font-semibold tabular-nums">{d.day}</span>
          </button>
        );
      })}
    </div>
  );
}
