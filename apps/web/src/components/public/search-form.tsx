'use client';

import type { LocalDate } from '@apex/contracts';
import { useRouter } from 'next/navigation';
import { type FormEvent, useId, useState } from 'react';
import { MinusIcon, PlusIcon, usePeopleStep } from '@/components/reservations/people-stepper';
import { cx } from '@/components/ui/cx';
import type { DayPeriod, PublicSearch, PublicType } from '@/lib/public/search';
import { MAX_PEOPLE } from '@/lib/reservations/new-reservation';

type Layout = 'desktop' | 'mobile';

const TYPE_OPTIONS: readonly [PublicType, string][] = [
  ['ALL', 'Todos os recursos'],
  ['VIP', 'Sala VIP'],
  ['GATE', 'Gate'],
  ['HANGAR', 'Hangar'],
  ['SERV', 'Serviços de solo'],
];

/** O celular encurta os períodos (MobileHome.dc.html:51). */
const PERIOD_OPTIONS: Record<Layout, readonly [DayPeriod, string][]> = {
  desktop: [
    ['any', 'Qualquer horário'],
    ['morning', 'Manhã, 6h às 12h'],
    ['afternoon', 'Tarde, 12h às 18h'],
    ['night', 'Noite, 18h às 24h'],
  ],
  mobile: [
    ['any', 'Qualquer'],
    ['morning', 'Manhã'],
    ['afternoon', 'Tarde'],
    ['night', 'Noite'],
  ],
};

/** `.fld` do protótipo: desktop sem fundo (Home.dc.html:19); celular em caixa #F4F6FA (MobileHome:29). */
const FIELD: Record<Layout, string> = {
  desktop: 'flex min-w-0 flex-col gap-1.5 rounded-[14px] px-[18px] py-2.5',
  mobile: 'flex flex-col gap-1 rounded-input-mobile bg-canvas px-3.5 py-2.5',
};
const LABEL: Record<Layout, string> = {
  desktop: 'text-[13px] font-medium text-ink-tertiary',
  mobile: 'text-xs font-medium text-ink-tertiary',
};
const CONTROL: Record<Layout, string> = {
  desktop: 'h-9 w-full border-0 bg-transparent p-0 text-base text-ink',
  mobile: 'h-[30px] w-full border-0 bg-transparent p-0 text-base text-ink',
};

/** Fio de 1px entre os campos do desktop (Home.dc.html:101). */
function Divider() {
  return <span aria-hidden="true" className="my-3.5 w-px bg-border" />;
}

function SearchIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

/**
 * "Pessoas" da busca: o mesmo comportamento do PeopleStepper da Nova reserva (`usePeopleStep`),
 * com o desenho da Home. Desktop (Home.dc.html:122-129): rótulo 13px acima, botões redondos de
 * 36px, com área de toque de 44px por um pseudo-elemento; celular (MobileHome.dc.html:54-61):
 * rótulo 15px à esquerda e botões de 44px. O valor vai no campo oculto `pessoas`.
 */
function PeopleField({ layout, initial }: { layout: Layout; initial: number }) {
  const [value, setValue] = useState(initial);
  const labelId = `${useId()}-pessoas`;
  const { decRef, incRef, canDec, canInc, step, onKeyDown } = usePeopleStep({
    value,
    onChange: setValue,
    min: 1,
    max: MAX_PEOPLE,
  });
  const desktop = layout === 'desktop';
  const button = cx(
    'flex shrink-0 cursor-pointer items-center justify-center rounded-full border border-border-input bg-surface text-navy disabled:cursor-not-allowed disabled:opacity-40',
    desktop ? "relative size-9 before:absolute before:-inset-1 before:content-['']" : 'size-11',
  );

  return (
    <div
      className={cx(
        FIELD[layout],
        desktop ? 'flex-[1_1_170px]' : 'flex-row items-center justify-between',
      )}
    >
      <span id={labelId} className={desktop ? LABEL.desktop : 'text-[15px] font-medium text-ink'}>
        Pessoas
      </span>
      <div
        role="group"
        aria-labelledby={labelId}
        onKeyDown={onKeyDown}
        className={cx('flex items-center', desktop ? 'h-9 gap-2.5' : 'gap-3')}
      >
        <button
          ref={decRef}
          type="button"
          aria-label="Menos uma pessoa"
          disabled={!canDec}
          onClick={() => step(-1)}
          className={button}
        >
          <MinusIcon />
        </button>
        <output
          aria-live="polite"
          className={cx(
            'text-center tabular-nums',
            desktop ? 'min-w-6 text-[17px] font-semibold' : 'min-w-[22px] text-lg font-bold',
          )}
        >
          {value}
        </output>
        <button
          ref={incRef}
          type="button"
          aria-label="Mais uma pessoa"
          disabled={!canInc}
          onClick={() => step(1)}
          className={button}
        >
          <PlusIcon />
        </button>
      </div>
      <input type="hidden" name="pessoas" value={value} />
    </div>
  );
}

/**
 * Card de busca da Home (Home.dc.html:96-131 no desktop, MobileHome.dc.html:47-63 no celular).
 *
 * É um `<form method="get">` de verdade: sem JavaScript, o navegador monta
 * `/?tipo=&data=&periodo=&pessoas=` e a âncora `#recursos` leva aos resultados, como o
 * "Ver disponibilidade" do protótipo. Com JavaScript, o envio vira navegação do App Router (só a
 * região de resultados troca, num <Suspense key> novo a cada resposta; ver a página). Client
 * Component só pelo stepper e pelo envio; tipo, data e período são campos nativos não controlados.
 */
export function SearchForm({
  layout,
  search,
  today,
}: {
  layout: Layout;
  search: PublicSearch;
  today: LocalDate;
}) {
  const router = useRouter();
  const id = useId();
  const desktop = layout === 'desktop';

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === 'string') params.append(key, value);
    }
    router.push(`/?${params.toString()}#recursos`);
  }

  const typeField = (
    <div className={cx(FIELD[layout], desktop && 'flex-[1.3_1_200px]')}>
      <label htmlFor={`${id}-tipo`} className={LABEL[layout]}>
        Tipo de recurso
      </label>
      <select id={`${id}-tipo`} name="tipo" defaultValue={search.type} className={CONTROL[layout]}>
        {TYPE_OPTIONS.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
  const dateField = (
    <div className={cx(FIELD[layout], desktop && 'flex-[1_1_180px]')}>
      <label htmlFor={`${id}-data`} className={LABEL[layout]}>
        Data
      </label>
      <input
        id={`${id}-data`}
        type="date"
        name="data"
        min={today}
        defaultValue={search.date}
        className={CONTROL[layout]}
      />
    </div>
  );
  const periodField = (
    <div className={cx(FIELD[layout], desktop && 'flex-[1_1_180px]')}>
      <label htmlFor={`${id}-periodo`} className={LABEL[layout]}>
        Horário <span className="font-normal text-ink-secondary">(opcional)</span>
      </label>
      <select
        id={`${id}-periodo`}
        name="periodo"
        defaultValue={search.period}
        className={CONTROL[layout]}
      >
        {PERIOD_OPTIONS[layout].map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
  const submit = (
    <button
      type="submit"
      className={cx(
        'flex cursor-pointer items-center justify-center border-0 bg-navy text-base font-semibold text-white',
        desktop
          ? 'min-h-16 flex-[0_0_auto] gap-2.5 rounded-card px-7'
          : 'h-[54px] gap-2 rounded-button-mobile',
      )}
    >
      <SearchIcon />
      Ver disponibilidade
    </button>
  );

  return (
    <form
      role="search"
      aria-label="Ver disponibilidade"
      method="get"
      action="/#recursos"
      onSubmit={onSubmit}
      className={cx(
        'relative bg-surface',
        desktop
          ? 'flex flex-wrap items-stretch gap-1 rounded-[22px] p-2.5 shadow-search'
          : 'flex flex-col gap-2 rounded-modal p-3 shadow-search-mobile',
      )}
    >
      {desktop ? (
        <>
          {typeField}
          <Divider />
          {dateField}
          <Divider />
          {periodField}
          <Divider />
          <PeopleField layout="desktop" initial={search.people} />
          {submit}
        </>
      ) : (
        <>
          {typeField}
          <div className="grid grid-cols-2 gap-2">
            {dateField}
            {periodField}
          </div>
          <PeopleField layout="mobile" initial={search.people} />
          {submit}
        </>
      )}
    </form>
  );
}
