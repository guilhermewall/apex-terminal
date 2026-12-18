import { type LocalDate, localDate } from '@apex/contracts';
import { saoPauloToday } from '@/lib/format/datetime';
import { MAX_PEOPLE } from '@/lib/reservations/new-reservation';

export type PublicType = 'ALL' | 'VIP' | 'GATE' | 'HANGAR' | 'SERV';
export type DayPeriod = 'any' | 'morning' | 'afternoon' | 'night';
export type PublicSearch = { type: PublicType; date: LocalDate; period: DayPeriod; people: number };

type RawParams = Record<string, string | string[] | undefined>;

const TYPES: readonly PublicType[] = ['ALL', 'VIP', 'GATE', 'HANGAR', 'SERV'];
const PERIODS: readonly DayPeriod[] = ['any', 'morning', 'afternoon', 'night'];
const DEFAULT_PEOPLE = 2;
/** Até onde a data da URL vale (hoje + 90 dias): sem teto, cada data distinta seria uma chave de cache nova. */
const MAX_DAYS_AHEAD = 90;

const addDays = (day: LocalDate, days: number): LocalDate =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10) as LocalDate;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

function oneOf<T extends string>(values: readonly T[], raw: string | undefined, fallback: T): T {
  const found = values.find((value) => value.toLowerCase() === raw?.toLowerCase());
  return found ?? fallback;
}

/**
 * Parâmetros da URL da página pública (`tipo`, `data`, `periodo`, `pessoas`). Nada aqui falha:
 * valor ausente, inválido ou fora do intervalo cai no default, e data passada ou além de hoje + 90 dias vira hoje.
 */
export function parsePublicSearch(sp: RawParams, now: Date): PublicSearch {
  const today = saoPauloToday(now);
  const last = addDays(today, MAX_DAYS_AHEAD);
  const date = localDate.safeParse(first(sp.data));
  const rawPeople = first(sp.pessoas)?.trim();
  const people = rawPeople ? Number(rawPeople) : Number.NaN;
  return {
    type: oneOf(TYPES, first(sp.tipo), 'ALL'),
    date: date.success && date.data >= today && date.data <= last ? date.data : today,
    period: oneOf(PERIODS, first(sp.periodo), 'any'),
    people: Number.isInteger(people) ? Math.min(MAX_PEOPLE, Math.max(1, people)) : DEFAULT_PEOPLE,
  };
}
