import { localDate, type LocalDate, type SlotBoardResponse, uuid } from '@apex/contracts';
import { saoPauloToday } from '@/lib/format/datetime';

/**
 * Estado do admin de slots que vive na URL (`/admin/slots?date=&slot=` ou
 * `?date=&resource=&start=&end=`). A URL é a única fonte: o clique no mapa só a reescreve, e a
 * página (Server Component) a lê de novo e decide o painel.
 */
export const ADMIN_SLOTS_PATH = '/admin/slots';

export type BoardSelection =
  | { kind: 'slot'; slotId: string }
  /** `start`/`end` em HH:MM do dia do board, em São Paulo; `resourceId` null = o painel escolhe. */
  | { kind: 'new'; resourceId: string | null; start: string; end: string }
  | { kind: 'none' };

export type BoardQuery = {
  date: LocalDate;
  selection: BoardSelection;
  /**
   * Recurso em foco pedido na URL (`resource`): o da seleção de novo slot, ou só o chip escolhido
   * no celular (`?resource=` sem horário). Null = o da seleção ou o primeiro recurso.
   */
  focusResourceId: string | null;
};

export type RawSearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/** HH:MM de 00:00 a 23:59, com dois dígitos (o formato do `input type=time`). */
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "15:30" → 930. Só para horários já validados por `TIME`. */
export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number) as [number, number];
  return hours * 60 + minutes;
}

const validTime = (value: string | undefined): value is string =>
  value !== undefined && TIME.test(value);
const validUuid = (value: string | undefined): value is string =>
  value !== undefined && uuid.safeParse(value).success;

/**
 * Lê os searchParams do admin. Nada aqui lança: cada valor ruim cai no padrão (Foco de revisão 4).
 * - `date` fora de AAAA-MM-DD ou inexistente → hoje em São Paulo;
 * - `slot` que não é UUID → nenhuma seleção (um UUID que não está no board do dia cai depois, em
 *   `reconcileSelection`);
 * - `start`/`end` fora de HH:MM, ou `start` >= `end` → nenhuma seleção;
 * - `resource` que não é UUID → nenhuma seleção nem foco.
 * `slot` ganha de `resource/start/end` quando os dois vêm.
 */
export function parseBoardQuery(params: RawSearchParams, now: Date): BoardQuery {
  const rawDate = first(params.date);
  const date = localDate.safeParse(rawDate).success ? (rawDate as LocalDate) : saoPauloToday(now);

  const slot = first(params.slot);
  const resource = first(params.resource);
  const start = first(params.start);
  const end = first(params.end);

  const badResource = resource !== undefined && !validUuid(resource);
  const focusResourceId = validUuid(resource) ? resource : null;
  const none = { date, selection: { kind: 'none' } as const, focusResourceId };

  if (slot !== undefined) {
    return validUuid(slot) ? { ...none, selection: { kind: 'slot', slotId: slot } } : none;
  }
  if (start === undefined && end === undefined) return none;
  if (badResource || !validTime(start) || !validTime(end))
    return { ...none, focusResourceId: null };
  if (timeToMinutes(start) >= timeToMinutes(end)) return none;
  return { ...none, selection: { kind: 'new', resourceId: focusResourceId, start, end } };
}

/**
 * A seleção diante do board do dia: um slot que não está nele (outro dia, removido, inventado) vira
 * `none`, e um novo slot num recurso que o board não tem também. Nunca um estado impossível.
 */
export function reconcileSelection(
  selection: BoardSelection,
  board: SlotBoardResponse,
): BoardSelection {
  if (selection.kind === 'slot') {
    const found = board.resources.some(({ slots }) => slots.some((s) => s.id === selection.slotId));
    return found ? selection : { kind: 'none' };
  }
  if (selection.kind === 'new' && selection.resourceId !== null) {
    const known = board.resources.some(({ resource }) => resource.id === selection.resourceId);
    return known ? selection : { kind: 'none' };
  }
  return selection;
}

/**
 * Endereço de um estado do admin (cliques no mapa, na lista e nos chips). A data vai sempre; os
 * dois-pontos dos horários ficam legíveis (`start=15:00`; ":" é válido numa query).
 */
export function boardHref(
  date: LocalDate,
  selection: BoardSelection,
  focusResourceId?: string | null,
): string {
  const query = new URLSearchParams({ date });
  if (selection.kind === 'slot') query.set('slot', selection.slotId);
  else if (selection.kind === 'new') {
    if (selection.resourceId !== null) query.set('resource', selection.resourceId);
    query.set('start', selection.start);
    query.set('end', selection.end);
  } else if (focusResourceId) query.set('resource', focusResourceId);
  return `${ADMIN_SLOTS_PATH}?${query.toString().replace(/%3A/g, ':')}`;
}

/**
 * O mesmo estado em outro dia (setas e campo de data): um slot é de um dia só e sai; o novo slot
 * (recurso e horário) e o recurso em foco seguem.
 */
export function dayHref(
  date: LocalDate,
  selection: BoardSelection,
  focusResourceId: string | null,
): string {
  return selection.kind === 'new'
    ? boardHref(date, selection)
    : boardHref(date, { kind: 'none' }, focusResourceId);
}

/**
 * Aviso de sucesso de uma mutação do painel, que chega pela URL (`?note=`) junto com o estado novo:
 * - `removed`: o slot foi removido; o painel de novo slot (com o recurso e o horário dele) mostra
 *   "Slot das {a} às {b} removido {da|do} {recurso}." (AdminSlots.dc.html:129, :328);
 * - `confirmed`: o pedido foi confirmado; o painel da reserva mostra "Reserva {código}
 *   confirmada." e quantos pedidos foram recusados (`rejected`, a contagem da API; :188, :311).
 * Efêmero: `NoteCleanup` tira o parâmetro da barra de endereço logo depois de mostrar.
 */
export type BoardNote = { kind: 'removed' } | { kind: 'confirmed'; rejected: number };

const COUNT = /^\d{1,3}$/;

/** Lê o aviso da URL; só vale no painel a que pertence (removido no novo slot, confirmado num slot). */
export function parseBoardNote(
  params: RawSearchParams,
  selection: BoardSelection,
): BoardNote | null {
  const note = first(params.note);
  if (note === 'removed') return selection.kind === 'new' ? { kind: 'removed' } : null;
  if (note === 'confirmed' && selection.kind === 'slot') {
    const rejected = first(params.rejected);
    return { kind: 'confirmed', rejected: rejected && COUNT.test(rejected) ? Number(rejected) : 0 };
  }
  return null;
}

/** O endereço de um estado com o aviso de sucesso (o redirect das actions do painel). */
export function noteHref(href: string, note: BoardNote): string {
  const query = new URLSearchParams({ note: note.kind });
  if (note.kind === 'confirmed') query.set('rejected', String(note.rejected));
  return `${href}&${query.toString()}`;
}

/**
 * Dois endereços do admin são o mesmo estado? Mesmo caminho e os mesmos parâmetros, em qualquer
 * ordem e com ou sem ":" codificado. Serve para o cliente saber se a action pede outra página
 * (`href`) e se a página que chegou é a que a mutação esperava.
 */
export function sameBoardHref(a: string, b: string): boolean {
  const normalize = (href: string) => {
    const url = new URL(href, 'http://apex.local');
    const entries = [...url.searchParams.entries()].map(([k, v]) => `${k}=${v}`).sort();
    return `${url.pathname}?${entries.join('&')}`;
  };
  return normalize(a) === normalize(b);
}

/** O início e o fim crus da URL (como chegaram, válidos ou não): o que a página desenhou. */
export function rawTimes(params: RawSearchParams): { start: string | null; end: string | null } {
  return { start: first(params.start) ?? null, end: first(params.end) ?? null };
}

/**
 * O endereço que a página leu, cru (valores inválidos e o aviso `note` inclusos): é o que
 * `RegionArrived` informa ao provedor para ele reconhecer a página pedida por uma mutação.
 */
export function rawHref(params: RawSearchParams): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const v = first(value);
    if (v !== undefined) query.set(key, v);
  }
  const text = query.toString();
  return text ? `${ADMIN_SLOTS_PATH}?${text}` : ADMIN_SLOTS_PATH;
}
