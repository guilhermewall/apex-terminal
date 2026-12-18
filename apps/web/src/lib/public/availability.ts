import 'server-only';
import {
  type LocalDate,
  type ResourceResponse,
  type ResourceType,
  type SlotResponse,
  slotResponse,
} from '@apex/contracts';
import { unstable_rethrow } from 'next/navigation';
import { z } from 'zod';
import type { ResourcePhotoData } from '@/components/reservations/resource-photo';
import { publicCache } from '@/lib/api/cache-policy';
import { apiFetch } from '@/lib/api/server';
import { formatTime, noonInSaoPaulo, toLocalDate } from '@/lib/format/datetime';
import { fetchResources } from '@/lib/reservations/new-data';
import { resolveResourcePhoto } from '@/lib/resources/photo';
import type { DayPeriod, PublicSearch, PublicType } from './search';

/**
 * Loaders da página pública. Só falam com `/resources` e `GET /slots?` (públicos, sem token,
 * com `publicCache`): o único dado de ocupação que existe aqui é o `available` do slot, nunca
 * reserva, passageiro ou pedido pendente.
 */

type GroupKey = Exclude<PublicType, 'ALL'>;
export type PublicResourceCard = {
  resource: ResourceResponse;
  photo: ResourcePhotoData;
  /** Mais pessoas do que a capacidade: o card fica esmaecido, mas os horários continuam. */
  overCapacity: boolean;
  times: { slotId: string; time: string }[];
  /** Primeiro dia (até 7 à frente) com horário livre, quando o dia buscado não tem. */
  nextDay: { date: LocalDate; time: string } | null;
};
export type ResourceGroup = { key: GroupKey; resources: PublicResourceCard[] };
export type NextFree = {
  slotId: string;
  resourceId: string;
  startsAt: string;
  endsAt: string;
  date: LocalDate;
  /** Início e fim em São Paulo ("13:00", "14:00"): o cartão do hero mostra os dois. */
  time: string;
  endTime: string;
};
export type PublicAvailability = {
  groups: ResourceGroup[];
  nextFree: NextFree | null;
  fetchedAt: string;
};

/** Ordem do protótipo. */
const GROUP_ORDER: readonly GroupKey[] = ['VIP', 'GATE', 'HANGAR', 'SERV'];
const GROUP_OF: Record<ResourceType, GroupKey> = {
  VIP_LOUNGE: 'VIP',
  GATE: 'GATE',
  HANGAR: 'HANGAR',
  FUEL: 'SERV',
  CATERING: 'SERV',
  HANDLING: 'SERV',
};
const NEXT_DAY_LOOKAHEAD = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

const PERIOD_HOURS: Record<Exclude<DayPeriod, 'any'>, readonly [number, number]> = {
  morning: [6, 12],
  afternoon: [12, 18],
  night: [18, 24],
};

/** Hora de início em São Paulo dentro do período: início inclusivo, fim exclusivo. */
export function periodMatches(startsAtIso: string, period: DayPeriod): boolean {
  if (period === 'any') return true;
  const hour = Number(formatTime(startsAtIso).slice(0, 2));
  const [from, to] = PERIOD_HOURS[period];
  return hour >= from && hour < to;
}

const addDays = (date: LocalDate, days: number): LocalDate =>
  toLocalDate(new Date(noonInSaoPaulo(date).getTime() + days * DAY_MS).toISOString());

/**
 * Horários livres do dia, de todos os recursos. Sem `partySize` de propósito: um recurso pequeno
 * demais para o grupo aparece esmaecido, mas continua mostrando seus horários, então o
 * esmaecimento é calculado aqui a partir da `capacity` e não pela API. O cache público vale
 * 60 s, por isso o que já começou é filtrado de novo.
 */
async function fetchFreeSlots(date: LocalDate, now: Date): Promise<SlotResponse[]> {
  const slots = await apiFetch(`/slots?date=${date}&availability=free`, {
    schema: z.array(slotResponse),
    ...publicCache(['slots']),
  });
  return slots
    .filter((slot) => new Date(slot.startsAt).getTime() > now.getTime())
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

const byResource = (slots: SlotResponse[]) => {
  const map = new Map<string, SlotResponse[]>();
  for (const slot of slots) map.set(slot.resourceId, [...(map.get(slot.resourceId) ?? []), slot]);
  return map;
};

export async function getPublicAvailability(
  search: PublicSearch,
  now: Date,
): Promise<PublicAvailability> {
  const [resources, daySlots] = await Promise.all([
    fetchResources(),
    fetchFreeSlots(search.date, now),
  ]);
  const visible = resources.filter(
    (resource) => search.type === 'ALL' || GROUP_OF[resource.type] === search.type,
  );
  const slotsByResource = byResource(daySlots);

  const cards = visible.map((resource): PublicResourceCard => {
    const slots = (slotsByResource.get(resource.id) ?? []).filter((slot) =>
      periodMatches(slot.startsAt, search.period),
    );
    return {
      resource,
      photo: resolveResourcePhoto(resource, 'cover'),
      overCapacity: resource.capacity !== null && search.people > resource.capacity,
      times: slots.map((slot) => ({ slotId: slot.id, time: formatTime(slot.startsAt) })),
      nextDay: null,
    };
  });

  // Um dia por vez, uma chamada para todos os recursos sem horário; para quando ninguém falta.
  const foundLater = new Map<string, SlotResponse>();
  let pending = cards.filter((card) => card.times.length === 0);
  for (let offset = 1; offset <= NEXT_DAY_LOOKAHEAD && pending.length > 0; offset += 1) {
    const date = addDays(search.date, offset);
    const found = byResource(await fetchFreeSlots(date, now));
    for (const card of pending) {
      const first = found
        .get(card.resource.id)
        ?.find((slot) => periodMatches(slot.startsAt, search.period));
      if (first) {
        card.nextDay = { date, time: formatTime(first.startsAt) };
        foundLater.set(card.resource.id, first);
      }
    }
    pending = pending.filter((card) => card.nextDay === null);
  }

  // Próximo livre, coerente com os filtros de tipo, período e pessoas: o início mais cedo do dia
  // buscado entre os recursos visíveis que comportam o grupo (R6: hangar e serviço sempre
  // comportam); sem nenhum, o mais cedo entre os `nextDay` desses recursos (data, depois hora).
  const eligibleIds = new Set(
    cards.filter((card) => !card.overCapacity).map((card) => card.resource.id),
  );
  const sameDay = daySlots.find(
    (slot) => eligibleIds.has(slot.resourceId) && periodMatches(slot.startsAt, search.period),
  );
  const earliest =
    sameDay ??
    [...foundLater.values()]
      .filter((slot) => eligibleIds.has(slot.resourceId))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const nextFree: NextFree | null = earliest
    ? {
        slotId: earliest.id,
        resourceId: earliest.resourceId,
        startsAt: earliest.startsAt,
        endsAt: earliest.endsAt,
        date: toLocalDate(earliest.startsAt),
        time: formatTime(earliest.startsAt),
        endTime: formatTime(earliest.endsAt),
      }
    : null;

  const groups = GROUP_ORDER.map((key) => ({
    key,
    resources: cards.filter((card) => GROUP_OF[card.resource.type] === key),
  })).filter((group) => group.resources.length > 0);

  return { groups, nextFree, fetchedAt: now.toISOString() };
}

/**
 * `getPublicAvailability` que não derruba a página (R5): com a API fora, devolve `null` e a Home
 * mostra cabeçalho, hero sem o cartão, Dúvidas e rodapé; a região de resultados (Tarefa 4) lê o
 * mesmo `null` para mostrar o aviso de rede. Erros de controle do Next (redirect, notFound,
 * renderização dinâmica) seguem adiante.
 */
export async function loadPublicAvailabilitySafe(
  search: PublicSearch,
  now: Date,
): Promise<PublicAvailability | null> {
  try {
    return await getPublicAvailability(search, now);
  } catch (error) {
    unstable_rethrow(error);
    console.error('[public] disponibilidade indisponível', error);
    return null;
  }
}
