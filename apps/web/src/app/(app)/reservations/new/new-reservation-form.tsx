'use client';

import type { LocalDate, ResourceResponse } from '@apex/contracts';
import Link from 'next/link';
import { type FormEvent, useActionState, useEffect, useId, useMemo, useRef, useState } from 'react';
import { CapacityChip } from '@/components/reservations/capacity-chip';
import { DayChip, DayField } from '@/components/reservations/new/day-field';
import {
  type Availability,
  DesktopResourceCard,
  MobileResourceCard,
} from '@/components/reservations/new/resource-cards';
import { SlotPicker, type SlotPickerStatus } from '@/components/reservations/new/slot-picker';
import {
  MOBILE_NOTE,
  MobileSummaryBar,
  type SummaryData,
  SummaryTicket,
} from '@/components/reservations/new/summary';
import { TypeFilter } from '@/components/reservations/new/type-filter';
import { PeopleStepper } from '@/components/reservations/people-stepper';
import { ResourcePhoto, type ResourcePhotoData } from '@/components/reservations/resource-photo';
import { UserMenu } from '@/components/shell/user-menu';
import type { ShellUser } from '@/components/shell/user-identity';
import { Banner } from '@/components/ui/banner';
import { cx } from '@/components/ui/cx';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import {
  availabilityLine,
  capacityOverflow,
  type CreateField,
  type CreateState,
  type DaySlots,
  dayChipLabel,
  dayLabel,
  DESKTOP_FILTERS,
  type FieldErrors,
  isService,
  matchesFilter,
  MAX_PEOPLE,
  MOBILE_FILTERS,
  newReservationHref,
  resourceSubtitle,
  slotChoices,
  type TypeFilter as Filter,
  validateCreate,
} from '@/lib/reservations/new-reservation';
import { createReservationAction, loadDaySlotsAction } from './actions';

export type ResourceOption = { resource: ResourceResponse; photo: ResourcePhotoData };
export type Notice = { title: string; detail?: string };

type Day = { date: LocalDate; slots: DaySlots['slots'] | null; status: 'ok' | 'loading' | 'error' };
type Passenger = {
  fullName: string;
  document: string;
  email: string;
  aircraftRegistration: string;
  notes: string;
};

const EMPTY_PASSENGER: Passenger = {
  fullName: '',
  document: '',
  email: '',
  aircraftRegistration: '',
  notes: '',
};

/** Ordem do foco no primeiro erro: a ordem da tela. */
const FIELD_ORDER: CreateField[] = [
  'slotId',
  'partySize',
  'passenger.fullName',
  'passenger.document',
  'passenger.email',
  'passenger.aircraftRegistration',
  'notes',
];

const pessoas = (n: number) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;

/**
 * Formulário da Nova reserva (NewReservation.dc.html no desktop; MobileNew.dc.html no celular, em
 * duas etapas). Um só `<form>` para os dois breakpoints, para cada campo existir uma vez; o que
 * muda de lugar entre eles (Pessoas fora ou dentro do "Passageiro principal", resumo em cartão ou
 * rodapé, lista ou grade de recursos) é desenhado duas vezes, sem `name`, e o valor vai num campo
 * oculto só.
 *
 * - Recurso e horário são estado do client; a URL acompanha (`history.replaceState`/`pushState`,
 *   que o App Router sincroniza) para um recarregar voltar ao mesmo ponto. Trocar o dia lê os
 *   horários por uma Server Action: nada de navegação RSC, e o que já foi digitado fica.
 * - Validação no client com o mesmo `createReservationBody` da action; a regra R7 (capacidade)
 *   aparece ao vivo no campo Pessoas e desabilita o envio, como no protótipo.
 * - `Idempotency-Key`: a da montagem (gerada pela página) até a action devolver outra. Enquanto a
 *   action roda, o botão fica pendente e um segundo envio é descartado.
 */
export function NewReservationForm({
  initialKey,
  today,
  date: initialDate,
  resources,
  day: initialDay,
  initialResourceId,
  initialSlotId,
  notice,
  initialStep,
  user,
}: {
  initialKey: string;
  today: LocalDate;
  date: LocalDate;
  resources: ResourceOption[];
  /** Horários do dia inicial; null se a leitura falhou (o bloco "Horário" oferece tentar de novo). */
  day: DaySlots | null;
  initialResourceId?: string;
  initialSlotId?: string;
  /** Aviso da página: o horário do link (?slotId) não dá mais. */
  notice?: Notice;
  /** Etapa do celular pedida na URL (?step=resource). */
  initialStep?: 'resource';
  user: ShellUser;
}) {
  const [state, formAction, pending] = useActionState<CreateState, FormData>(
    createReservationAction,
    { idempotencyKey: initialKey },
  );
  const knownResource = (id: string | undefined) =>
    id && resources.some((r) => r.resource.id === id) ? id : null;
  const [resourceId, setResourceId] = useState<string | null>(knownResource(initialResourceId));
  const [slotId, setSlotId] = useState<string | null>(initialSlotId ?? null);
  const [people, setPeople] = useState(1);
  const [passenger, setPassenger] = useState<Passenger>(EMPTY_PASSENGER);
  const [day, setDay] = useState<Day>({
    date: initialDate,
    slots: initialDay?.slots ?? null,
    status: initialDay ? 'ok' : 'error',
  });
  // Link com horário válido: o recurso já foi escolhido, então a grade abre no tipo dele (o card
  // fica no topo, ainda selecionado). O filtro do celular não muda: lá a etapa já resolve.
  const [desktopFilter, setDesktopFilter] = useState<Filter>(
    () =>
      (initialSlotId
        ? resources.find((r) => r.resource.id === knownResource(initialResourceId))?.resource.type
        : undefined) ?? 'ALL',
  );
  const [mobileFilter, setMobileFilter] = useState<Filter>('ALL');
  const [localErrors, setLocalErrors] = useState<FieldErrors | null>(null);
  const inFlight = useRef(false);
  const landed = useRef(false);
  const dayRequest = useRef<string | null>(null);
  const ids = useId();

  // Resultado novo da action: os horários relidos (409 e afins) substituem os do dia, e um horário
  // que não dá mais sai da seleção.
  const [seenState, setSeenState] = useState(state);
  const [submitted, setSubmitted] = useState(false);
  if (state !== seenState) {
    setSeenState(state);
    setSubmitted(true);
    setLocalErrors(null);
    const fresh = state.daySlots;
    if (fresh) {
      setDay({ date: fresh.date, slots: fresh.slots, status: 'ok' });
      const still = fresh.slots.find((s) => s.id === slotId);
      if (!still || !still.available) setSlotId(null);
    }
  }
  useEffect(() => {
    inFlight.current = false;
  }, [state]);

  // Só falta o passageiro: no desktop o foco vai para "Nome completo" e a vista para o "Horário",
  // uma vez, na montagem; assim o horário escolhido e o formulário logo abaixo ficam à vista. No
  // celular não: o foco abriria o teclado, e lá a etapa do formulário já é a tela.
  useEffect(() => {
    if (landed.current) return;
    landed.current = true;
    if (!initialSlotId || !knownResource(initialResourceId)) return;
    if (typeof window.matchMedia !== 'function') return;
    if (!window.matchMedia('(min-width: 768px)').matches) return;
    const input = document.getElementById(`${ids}-passenger.fullName`);
    if (!input) return;
    input.focus({ preventScroll: true });
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    (document.getElementById(`${ids}-slots`) ?? input).scrollIntoView({
      block: 'start',
      behavior: reduce ? 'auto' : 'smooth',
    });
  }, []);

  const selected = resources.find((r) => r.resource.id === resourceId) ?? null;
  const selectedResource = selected?.resource ?? null;
  const countsPeople = selectedResource !== null && selectedResource.capacity !== null;
  const allResources = useMemo(() => resources.map((r) => r.resource), [resources]);

  const choices = useMemo(
    () => (resourceId && day.slots ? slotChoices(day.slots, resourceId, slotId) : []),
    [day.slots, resourceId, slotId],
  );
  const chosen = choices.find((c) => c.selected) ?? null;
  const freeByResource = useMemo(() => {
    const counts = new Map<string, number>();
    for (const slot of day.slots ?? []) {
      if (slot.available) counts.set(slot.resourceId, (counts.get(slot.resourceId) ?? 0) + 1);
    }
    return counts;
  }, [day.slots]);

  const errors: FieldErrors = localErrors ?? state.fieldErrors ?? {};
  const overflow = selectedResource
    ? capacityOverflow(selectedResource, people, allResources)
    : null;
  const peopleError = overflow ?? errors.partySize;
  // O aviso do link vale até o primeiro envio; depois manda o resultado da action.
  const banner: Notice | undefined = state.banner
    ? {
        title: state.banner.title ?? state.banner.message,
        ...(state.banner.detail && { detail: state.banner.detail }),
      }
    : submitted
      ? undefined
      : notice;

  // Etapa do celular. O estado manda e a URL acompanha (?step=resource), não o contrário: o
  // `useSearchParams` só muda depois do pushState, e derivar dele deixava a tela (e a URL, pelo
  // replaceState abaixo) presa na etapa antiga. Voltar/avançar do navegador chega por popstate.
  const [pickStep, setPickStep] = useState(initialStep === 'resource');
  useEffect(() => {
    const onPop = () =>
      setPickStep(new URLSearchParams(window.location.search).get('step') === 'resource');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const step: 'resource' | 'form' = pickStep || !selectedResource ? 'resource' : 'form';

  // A URL acompanha dia, recurso, horário e etapa (sem navegar): recarregar volta ao mesmo ponto.
  const href = newReservationHref({
    date: day.date,
    ...(resourceId && { resourceId }),
    ...(chosen && { slotId: chosen.id }),
    ...(pickStep && { step: 'resource' as const }),
  });
  useEffect(() => {
    if (`${window.location.pathname}${window.location.search}` !== href) {
      window.history.replaceState(window.history.state, '', href);
    }
  }, [href]);

  function goToStep(next: 'resource' | 'form', resource: string | null = resourceId) {
    setPickStep(next === 'resource');
    window.history.pushState(
      window.history.state,
      '',
      newReservationHref({
        date: day.date,
        ...(resource && { resourceId: resource }),
        ...(next === 'resource' && { step: 'resource' }),
      }),
    );
    window.scrollTo({ top: 0 });
  }

  function pickResource(id: string) {
    if (id !== resourceId) {
      setResourceId(id);
      setSlotId(null);
    }
  }

  /**
   * Abaixo de ~1100px a coluna da direita desce para depois da grade (flex-wrap, como no
   * protótipo): ao escolher um card, leva o "Horário" para a vista se ele estiver fora dela.
   */
  function revealSlots() {
    requestAnimationFrame(() => {
      const panel = document.getElementById(`${ids}-slots`);
      if (!panel || panel.getBoundingClientRect().top < window.innerHeight) return;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      panel.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    });
  }

  async function changeDay(next: LocalDate) {
    dayRequest.current = next;
    setDay({ date: next, slots: null, status: 'loading' });
    setSlotId(null);
    const result = await loadDaySlotsAction(next);
    if (dayRequest.current !== next) return; // outro dia foi pedido depois
    setDay(
      result.ok
        ? { date: next, slots: result.day.slots, status: 'ok' }
        : { date: next, slots: null, status: 'error' },
    );
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (pending || inFlight.current) {
      event.preventDefault();
      return;
    }
    const checked = validateCreate({
      slotId: chosen?.id ?? '',
      ...(countsPeople && { partySize: people }),
      ...passenger,
    });
    const found: FieldErrors = checked.ok ? {} : { ...checked.fieldErrors };
    if (overflow) found.partySize = overflow;
    if (Object.keys(found).length > 0) {
      event.preventDefault();
      setLocalErrors(found);
      const first = FIELD_ORDER.find((field) => found[field]);
      const target =
        first === 'slotId'
          ? document.getElementById(`${ids}-slots`)?.querySelector<HTMLElement>('button:enabled')
          : first
            ? document.getElementById(`${ids}-${first}`)
            : null;
      target?.focus();
      return;
    }
    setLocalErrors(null);
    inFlight.current = true;
  }

  const dayText = dayLabel(day.date);
  const summary: SummaryData = {
    resourceName: selectedResource?.name ?? null,
    detail: !selectedResource
      ? null
      : selectedResource.capacity !== null
        ? `${pessoas(people)} de até ${selectedResource.capacity}`
        : isService(selectedResource.type)
          ? 'Serviço, não conta pessoas'
          : selectedResource.capacityLabel,
    day: dayText,
    time: chosen?.start ?? null,
    footerLine: countsPeople ? `${dayText}, ${pessoas(people)}` : dayText,
    over: overflow !== null,
  };

  const availabilityOf = (
    resource: ResourceResponse,
    variant: 'desktop' | 'mobile',
  ): Availability =>
    day.status !== 'ok'
      ? { text: day.status === 'loading' ? 'Carregando horários…' : '—', tone: 'muted' }
      : availabilityLine(resource, freeByResource.get(resource.id) ?? 0, people, {
          date: day.date,
          today,
          variant,
        });

  const slotStatus: SlotPickerStatus = !selectedResource
    ? 'no-resource'
    : day.status === 'ok'
      ? 'ok'
      : day.status;

  const stepper = (className: string) =>
    countsPeople || !selectedResource ? (
      <div className={className}>
        <PeopleStepper
          value={people}
          onChange={setPeople}
          max={MAX_PEOPLE}
          {...(peopleError && { error: peopleError })}
        />
      </div>
    ) : null;

  const field = (name: keyof Passenger) => ({
    id: `${ids}-${name === 'notes' ? 'notes' : `passenger.${name}`}`,
    name: name === 'notes' ? 'notes' : `passenger.${name}`,
    value: passenger[name],
    onChange: (event: { target: { value: string } }) =>
      setPassenger((current) => ({ ...current, [name]: event.target.value })),
  });

  const bannerNode = (className?: string) =>
    banner ? (
      <Banner tone="error" title={banner.title} className={className}>
        {banner.detail}
      </Banner>
    ) : null;

  return (
    <>
      {/* Celular, etapa "escolher recurso" (MobileNew.dc.html:81-120) */}
      <div
        data-mobile-step="resource"
        className={cx('flex-col md:hidden', step === 'resource' ? 'flex' : 'hidden')}
      >
        {/* Header navy da etapa (MobileNew.dc.html:82-86): 10/12/20 de respiro, 4px entre linhas.
            O avatar com o menu da conta (Sair) divide a linha do "voltar": cada tela do celular
            traz o próprio acesso à conta. */}
        <header className="flex shrink-0 flex-col gap-1 bg-navy px-3 pt-2.5 pb-5 text-white">
          <div className="flex items-center justify-between">
            {selectedResource ? (
              <button
                type="button"
                onClick={() => goToStep('form')}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1 border-0 bg-transparent px-2 text-sm text-link-light"
              >
                <ChevronLeft size={18} />
                Voltar ao formulário
              </button>
            ) : (
              <Link
                href="/reservations"
                className="inline-flex min-h-11 items-center gap-1 px-2 text-sm text-link-light no-underline"
              >
                <ChevronLeft size={18} />
                Reservas
              </Link>
            )}
            <UserMenu user={user} />
          </div>
          <h1 className="m-0 px-2 text-[28px] font-semibold tracking-[-0.025em]">
            Escolha o recurso
          </h1>
          <p className="m-0 px-2 text-sm text-link-light">
            Livres em {dayText} para {pessoas(people)}.
          </p>
        </header>
        {step === 'resource' && bannerNode('mx-4 mt-4')}
        <TypeFilter
          options={MOBILE_FILTERS}
          value={mobileFilter}
          onChange={setMobileFilter}
          variant="mobile"
        />
        <div className="flex flex-col gap-2.5 px-4 pb-6">
          {resources
            .filter((r) => matchesFilter(r.resource.type, mobileFilter))
            .map(({ resource, photo }) => (
              <MobileResourceCard
                key={resource.id}
                resource={resource}
                photo={photo}
                subtitle={resourceSubtitle(resource, 'mobile')}
                availability={availabilityOf(resource, 'mobile')}
                selected={resource.id === resourceId}
                onSelect={() => {
                  pickResource(resource.id);
                  goToStep('form', resource.id);
                }}
              />
            ))}
        </div>
      </div>

      {/* Etapa "formulário" no celular; no desktop, a tela inteira */}
      <div
        data-mobile-step="form"
        className={cx('flex flex-col md:gap-6', step === 'resource' && 'max-md:hidden')}
      >
        {selected && (
          <div className="flex flex-col md:hidden">
            {/* Foto do recurso com o card sobreposto (MobileNew.dc.html:28-41) */}
            <div className="relative">
              <ResourcePhoto photo={selected.photo} variant="hero" priority />
              <Link
                href="/reservations"
                aria-label="Voltar para reservas"
                className="absolute top-3.5 left-3.5 flex size-11 items-center justify-center rounded-full bg-surface text-ink shadow-photo-button"
              >
                <ChevronLeft size={20} />
              </Link>
              <div className="absolute top-3.5 right-3.5 rounded-full shadow-photo-button">
                <UserMenu user={user} />
              </div>
            </div>
            <section
              aria-labelledby={`${ids}-mobile-title`}
              className="relative mx-4 -mt-14 flex flex-col gap-2.5 rounded-modal-sm bg-surface px-[18px] pt-[18px] pb-4 shadow-hero-card"
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-[13px] text-ink-secondary">Nova reserva</span>
                  <h1
                    id={`${ids}-mobile-title`}
                    className="m-0 text-2xl leading-[1.1] font-semibold tracking-[-0.02em]"
                  >
                    {selected.resource.name}
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={() => goToStep('resource')}
                  className="relative min-h-10 shrink-0 cursor-pointer rounded-input border border-border-input bg-surface px-3 text-sm text-navy before:absolute before:inset-x-0 before:-inset-y-0.5"
                >
                  Trocar
                </button>
              </div>
              <div className="flex flex-wrap gap-2 text-[13px]">
                <CapacityChip capacity={selected.resource} variant="tint" />
                <DayChip
                  date={day.date}
                  min={today}
                  label={dayChipLabel(day.date)}
                  onCommit={changeDay}
                />
              </div>
            </section>
          </div>
        )}

        {bannerNode('mx-4 mt-5 md:m-0')}

        <form
          action={formAction}
          onSubmit={onSubmit}
          noValidate
          aria-label="Nova reserva"
          className="flex flex-col md:flex-row md:flex-wrap md:items-start md:gap-6"
        >
          <input type="hidden" name="idempotencyKey" value={state.idempotencyKey} />
          <input type="hidden" name="date" value={day.date} />
          <input type="hidden" name="slotId" value={chosen?.id ?? ''} />
          {countsPeople && <input type="hidden" name="partySize" value={people} />}

          {/* Desktop: escolha do recurso (NewReservation.dc.html:53-107) */}
          <section
            aria-labelledby={`${ids}-resources`}
            className="hidden min-w-0 flex-[3_1_520px] flex-col gap-4 md:flex"
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id={`${ids}-resources`} className="m-0 text-xl font-semibold">
                Escolha o recurso
              </h2>
              <DayField date={day.date} min={today} onCommit={changeDay} />
            </div>
            <TypeFilter
              options={DESKTOP_FILTERS}
              value={desktopFilter}
              onChange={setDesktopFilter}
              variant="desktop"
            />
            <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3.5">
              {resources
                .filter((r) => matchesFilter(r.resource.type, desktopFilter))
                .map(({ resource, photo }) => (
                  <DesktopResourceCard
                    key={resource.id}
                    resource={resource}
                    photo={photo}
                    subtitle={resourceSubtitle(resource, 'desktop')}
                    availability={availabilityOf(resource, 'desktop')}
                    selected={resource.id === resourceId}
                    onSelect={() => {
                      pickResource(resource.id);
                      revealSlots();
                    }}
                  />
                ))}
            </div>
          </section>

          {/* Coluna da direita no desktop; o formulário no celular (MobileNew.dc.html:42-72) */}
          <div className="flex min-w-0 flex-col gap-[22px] px-4 pt-5 pb-6 md:flex-[2_1_340px] md:gap-5 md:p-0">
            <div id={`${ids}-slots`}>
              <SlotPicker
                status={slotStatus}
                choices={choices}
                subtitle={
                  selectedResource
                    ? `${selectedResource.name} em ${dayText}.`
                    : `Horários em ${dayText}.`
                }
                errorId={`${ids}-slot-error`}
                {...(errors.slotId && { error: errors.slotId })}
                onPick={(id) => setSlotId(id)}
                onRetry={() => changeDay(day.date)}
              />
            </div>

            {stepper('md:hidden')}

            <fieldset className="m-0 flex min-w-0 flex-col gap-3.5 border-0 p-0 md:gap-4 md:rounded-card md:border md:border-border md:bg-surface md:px-6 md:pt-[22px] md:pb-6">
              <legend className="mb-1 p-0 text-[17px] font-semibold md:float-left md:text-xl">
                Passageiro principal
              </legend>
              <p className="m-0 mb-0.5 text-[13px] leading-[1.45] text-ink-secondary md:clear-both md:-mt-2.5 md:mb-0 md:text-sm">
                Quem responde pela reserva: passageiro, tripulante ou operador.
              </p>
              {stepper('hidden md:block')}
              <Field label="Nome completo" error={errors['passenger.fullName']}>
                <Input {...field('fullName')} autoComplete="name" />
              </Field>
              <Field label="Documento" error={errors['passenger.document']}>
                <Input {...field('document')} mono autoComplete="off" />
              </Field>
              <Field label="E-mail para confirmação" error={errors['passenger.email']}>
                <Input {...field('email')} type="email" autoComplete="email" inputMode="email" />
              </Field>
              <Field
                label="Matrícula da aeronave"
                optional
                error={errors['passenger.aircraftRegistration']}
              >
                <Input {...field('aircraftRegistration')} mono autoCapitalize="characters" />
              </Field>
              <Field label="Observações" optional error={errors.notes}>
                <Textarea {...field('notes')} />
              </Field>
            </fieldset>

            <p className="m-0 text-sm leading-[1.5] text-ink-tertiary md:hidden">{MOBILE_NOTE}</p>

            <div className="hidden md:block">
              <SummaryTicket data={summary} pending={pending} />
            </div>
          </div>

          <MobileSummaryBar data={summary} pending={pending} />
        </form>
      </div>
    </>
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
