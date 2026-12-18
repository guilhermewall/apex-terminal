import { type LocalDate, listReservationsQuery, type ReservationStatus } from '@apex/contracts';

/**
 * Estado da listagem que vive na URL (`/reservations?status=&date=&page=`). A URL é a única fonte:
 * os filtros (Client Components) só a reescrevem, e a página (Server Component) a lê de novo.
 */
export type ListState = { status?: ReservationStatus; date: LocalDate; page: number };

export type RawSearchParams = Record<string, string | string[] | undefined>;

export const LIST_PATH = '/reservations';

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

// Cada campo é validado sozinho pelo schema do contrato: um valor ruim cai no padrão sem derrubar
// os outros, e nunca vira 500.
const fieldSchemas = listReservationsQuery.pick({ status: true, date: true, page: true }).shape;

/** Página mais alta aceita na URL: além disso é digitação ou ataque, e cai na página 1. */
export const MAX_LIST_PAGE = 10_000;

/** Lê os searchParams da página. Inválido = padrão (hoje em São Paulo, todas, página 1). */
export function parseListParams(params: RawSearchParams, today: LocalDate): ListState {
  const status = fieldSchemas.status.safeParse(first(params.status));
  const date = fieldSchemas.date.safeParse(first(params.date));
  const page = fieldSchemas.page.safeParse(first(params.page));
  const pageNumber =
    page.success && Number.isSafeInteger(page.data) && page.data <= MAX_LIST_PAGE ? page.data : 1;
  return {
    ...(status.success && status.data !== undefined && { status: status.data }),
    date: date.success && date.data !== undefined ? date.data : today,
    page: pageNumber,
  };
}

export type ListPatch = {
  status?: ReservationStatus | null;
  date?: LocalDate | null;
  page?: number | null;
};

/**
 * Nova query a partir da atual: `null` remove o parâmetro. Trocar status ou data volta para a
 * página 1 (a página antiga pode nem existir no novo filtro); a página 1 não aparece na URL.
 */
export function patchListSearch(current: URLSearchParams, patch: ListPatch): URLSearchParams {
  const next = new URLSearchParams(current);
  for (const key of ['status', 'date'] as const) {
    if (!(key in patch)) continue;
    const value = patch[key];
    if (value === null || value === undefined) next.delete(key);
    else next.set(key, value);
  }
  if ('page' in patch && patch.page != null && patch.page > 1) next.set('page', String(patch.page));
  else next.delete('page');
  return next;
}

/** Endereço completo de um estado da listagem (links de dia e de página, no servidor). */
export function listHref(state: Partial<ListState>): string {
  const query = patchListSearch(new URLSearchParams(), {
    status: state.status ?? null,
    date: state.date ?? null,
    page: state.page ?? null,
  }).toString();
  return query ? `${LIST_PATH}?${query}` : LIST_PATH;
}

/**
 * A API recusou os parâmetros da lista (validação): para onde ir. A listagem padrão (hoje, todas,
 * página 1), a não ser que já seja ela, e aí não há redirect possível (null) sem entrar em laço.
 */
export function invalidParamsFallback(state: ListState, today: LocalDate): string | null {
  const isDefault = state.status === undefined && state.date === today && state.page === 1;
  return isDefault ? null : LIST_PATH;
}

/** Página pedida além da última: para onde ir (null = está dentro dos limites). */
export function clampPage(page: number, totalPages: number): number | null {
  const last = Math.max(totalPages, 1);
  return page > last ? last : null;
}

/** Números da paginação: até 7 páginas, todas; acima disso, 1 … vizinhas … última. */
export function pageItems(current: number, total: number): Array<number | 'gap'> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, 'gap', total];
  if (current >= total - 3) return [1, 'gap', total - 4, total - 3, total - 2, total - 1, total];
  return [1, 'gap', current - 1, current, current + 1, 'gap', total];
}

// Aritmética de calendário puro: AAAA-MM-DD como data UTC ao meio-dia, sem fuso envolvido.
const toUtcNoon = (date: LocalDate) => new Date(`${date}T12:00:00Z`);
const fromUtc = (d: Date) => d.toISOString().slice(0, 10) as LocalDate;

export function addDays(date: LocalDate, days: number): LocalDate {
  const d = toUtcNoon(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

/** Os 7 dias (segunda a domingo) da semana que contém `date` (faixa de dias do MobileList). */
export function weekOf(date: LocalDate): LocalDate[] {
  const weekday = toUtcNoon(date).getUTCDay(); // 0 = domingo
  const monday = addDays(date, weekday === 0 ? -6 : 1 - weekday);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}
