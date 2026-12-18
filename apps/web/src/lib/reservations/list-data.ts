import 'server-only';
import {
  paginated,
  type PaginationMeta,
  reservationResponse,
  type ReservationStatus,
  ReservationStatus as StatusEnum,
} from '@apex/contracts';
import { privateNoStore } from '@/lib/api/cache-policy';
import { isApiError } from '@/lib/api/errors';
import { apiFetch } from '@/lib/api/server';
import type { ListState } from './list-query';
import { type ListRow, toListRow } from './list-row';

/** Reservas por página da listagem (o padrão do contrato). */
export const LIST_PAGE_SIZE = 10;

export type StatusCounts = Record<ReservationStatus | 'ALL', number>;

export type ListResult =
  | { kind: 'ok'; rows: ListRow[]; meta: PaginationMeta; counts: StatusCounts; fetchedAt: string }
  /** A API não respondeu (o apiFetch já tentou 3 vezes) ou respondeu 5xx. */
  | { kind: 'network' }
  /** A API recusou o token (o middleware não conseguiu renovar a tempo). */
  | { kind: 'unauthenticated' };

const listSchema = paginated(reservationResponse);

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  return `/reservations?${search.toString()}`;
}

/**
 * Dados da listagem: a página pedida e, para as abas de status, quantas reservas o dia tem em cada
 * status (a API não devolve contagens; cada uma é um GET com pageSize=1 lendo `meta.total`, em
 * paralelo). Tudo com o token do usuário, então nada vai ao cache compartilhado.
 */
export async function loadReservationsList(
  state: ListState,
  accessToken: string,
  now: Date = new Date(),
): Promise<ListResult> {
  const call = (params: Record<string, string | number | undefined>) =>
    apiFetch(query(params), { schema: listSchema, accessToken, ...privateNoStore() });
  try {
    const [list, ...perStatus] = await Promise.all([
      call({ date: state.date, page: state.page, pageSize: LIST_PAGE_SIZE, status: state.status }),
      ...StatusEnum.options.map((status) =>
        call({ date: state.date, page: 1, pageSize: 1, status }),
      ),
    ]);
    const counts = Object.fromEntries(
      StatusEnum.options.map((status, i) => [status, perStatus[i]!.meta.total]),
    ) as Record<ReservationStatus, number>;
    const all = Object.values(counts).reduce((sum, n) => sum + n, 0);
    return {
      kind: 'ok',
      rows: list.data.map(toListRow),
      meta: list.meta,
      counts: { ALL: all, ...counts },
      fetchedAt: now.toISOString(),
    };
  } catch (error) {
    if (isApiError(error)) {
      if (error.code === 'NETWORK_ERROR' || error.status >= 500) return { kind: 'network' };
      if (error.status === 401) return { kind: 'unauthenticated' };
    }
    throw error;
  }
}
