import type { LocalDate } from '@apex/contracts';
import {
  formatDayCompact,
  formatDayLong,
  formatShortDay,
  formatTime,
  noonInSaoPaulo,
} from '@/lib/format/datetime';
import type { PublicResourceCard, ResourceGroup } from './availability';
import type { DayPeriod, PublicType } from './search';

/**
 * Textos e regras de apresentação dos resultados da Home (Home.dc.html:130-209 no desktop,
 * MobileHome.dc.html:62-114 no celular). Funções puras: os componentes só montam a marcação.
 */

type GroupKey = ResourceGroup['key'];
export type ResultsLayout = 'desktop' | 'mobile';

/** `LABEL` do script do protótipo; o celular encurta "Serviços de solo" para "Serviços". */
const RESULT_LABEL: Record<ResultsLayout, Record<PublicType, string>> = {
  desktop: {
    ALL: 'Recursos',
    VIP: 'Salas VIP',
    GATE: 'Gates',
    HANGAR: 'Hangares',
    SERV: 'Serviços de solo',
  },
  mobile: {
    ALL: 'Recursos',
    VIP: 'Salas VIP',
    GATE: 'Gates',
    HANGAR: 'Hangares',
    SERV: 'Serviços',
  },
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Recursos livres para 2 pessoas" */
export function resultTitle(type: PublicType, people: number, layout: ResultsLayout): string {
  return `${RESULT_LABEL[layout][type]} livres para ${plural(people, 'pessoa', 'pessoas')}`;
}

/** "Horários de quinta, 17 de dezembro." (o protótipo diz "quarta": o dia da semana é o real) */
export function resultsDayText(date: LocalDate): string {
  return `Horários de ${formatDayLong(noonInSaoPaulo(date).toISOString()).replace('-feira', '')}.`;
}

/** "Qui, 17 dez, atualizado às 14:52" (MobileHome.dc.html:65) */
export function mobileUpdatedText(date: LocalDate, fetchedAt: string): string {
  return `${formatDayCompact(noonInSaoPaulo(date).toISOString())}, atualizado às ${formatTime(fetchedAt)}`;
}

/** "Próximo: 18 dez, 09:00" */
export function nextDayText(nextDay: NonNullable<PublicResourceCard['nextDay']>): string {
  return `Próximo: ${formatShortDay(noonInSaoPaulo(nextDay.date))}, ${nextDay.time}`;
}

/**
 * Recurso sem horário no dia buscado. O protótipo só mostra o dia de hoje ("Sem horários livres
 * hoje."); em outro dia, "hoje" seria falso. Com um período escolhido, pode haver horário livre
 * fora dele, então o texto fala do período.
 */
export function noTimesText(date: LocalDate, today: LocalDate, period: DayPeriod): string {
  if (period !== 'any') return 'Sem horários livres neste período.';
  return date === today ? 'Sem horários livres hoje.' : 'Sem horários livres neste dia.';
}

/** Galeria do recurso com o dia e o grupo da busca (o nome e a foto do card levam até ela). */
export function galleryHref(slug: string, date: LocalDate, people: number): string {
  const params = new URLSearchParams({ data: date, pessoas: String(people) });
  return `/resources/${slug}?${params.toString()}`;
}

const MAX_TIMES = 3;

/** Até 3 horários no card; o resto vira "e mais N" (Abastecimento Jet A-1, Home.dc.html:194). */
export function splitTimes<T>(times: readonly T[]): { shown: T[]; more: string | null } {
  const rest = times.length - MAX_TIMES;
  return { shown: times.slice(0, MAX_TIMES), more: rest > 0 ? `e mais ${rest}` : null };
}

/** Aviso do card esmaecido (`.warn`, Home.dc.html:139): "Comporta até 12 pessoas". */
export function overCapacityText(capacity: number): string {
  return `Comporta até ${plural(capacity, 'pessoa', 'pessoas')}`;
}

/** Linha do serviço no celular (MobileHome.dc.html:110): "5 horários, a partir de 15:30". */
export function serviceSummary(times: readonly { time: string }[]): string | null {
  const first = times[0];
  if (!first) return null;
  return `${plural(times.length, 'horário', 'horários')}, a partir de ${first.time}`;
}

export const GROUP_TITLE: Record<GroupKey, string> = {
  VIP: 'Salas VIP',
  GATE: 'Gates',
  HANGAR: 'Hangares',
  SERV: 'Serviços de solo',
};

/** Coluna de título do grupo no desktop (`.gh p`). */
export const GROUP_DESCRIPTION: Record<GroupKey, string> = {
  VIP: 'Espera privativa com acesso direto ao pátio. A capacidade conta o passageiro e os acompanhantes.',
  GATE: 'Embarque remoto com carro até a aeronave. Cada gate recebe um grupo por vez.',
  HANGAR: 'Pernoite e manutenção leve. Cada hangar guarda uma aeronave por vez.',
  SERV: 'Combinados com a sua sala, gate ou hangar. Serviços não contam pessoas.',
};

const COUNT_NOUN: Record<Exclude<GroupKey, 'SERV'>, [string, string]> = {
  VIP: ['sala', 'salas'],
  GATE: ['gate', 'gates'],
  HANGAR: ['hangar', 'hangares'],
};

/**
 * Nota ao lado do título do grupo no celular (MobileHome.dc.html:70, 79, 88, 97): "Até 16 pessoas
 * cada" / "1 aeronave cada" quando dois ou mais recursos têm a mesma capacidade; senão a contagem
 * ("3 salas"). Serviços: "Não contam pessoas".
 */
export function mobileGroupNote({ key, resources }: ResourceGroup): string {
  if (key === 'SERV') return 'Não contam pessoas';
  const capacities = new Set(
    resources.map(({ resource }) =>
      resource.capacity !== null
        ? `Até ${plural(resource.capacity, 'pessoa', 'pessoas')}`
        : resource.capacityLabel,
    ),
  );
  const [shared] = [...capacities];
  if (resources.length > 1 && capacities.size === 1 && shared) return `${shared} cada`;
  const [one, many] = COUNT_NOUN[key];
  return plural(resources.length, one, many);
}
