import 'server-only';
import { type LocalDate, type SlotBoardResponse, slotBoardResponse } from '@apex/contracts';
import { privateNoStore } from '@/lib/api/cache-policy';
import { isApiError } from '@/lib/api/errors';
import { apiFetch } from '@/lib/api/server';

export type BoardResult =
  | { kind: 'ok'; board: SlotBoardResponse; fetchedAt: string }
  /** A API não respondeu (o apiFetch já tentou 3 vezes) ou respondeu 5xx. */
  | { kind: 'network' }
  /** A API recusou o token (o middleware não conseguiu renovar a tempo). */
  | { kind: 'unauthenticated' }
  /** A API recusou o papel (o `requireRole` da página já barra; segunda linha). */
  | { kind: 'forbidden' }
  /** A API recusou a data (o parse da URL já valida; segunda linha). */
  | { kind: 'invalid' };

/**
 * Board do dia (`GET /slots/board?date=`): recursos com os slots, o status resolvido, o nº de
 * pedidos e o criador. Só ADMIN; com o token do usuário e sem cache compartilhado.
 */
export async function loadSlotBoard(
  date: LocalDate,
  accessToken: string,
  now: Date = new Date(),
): Promise<BoardResult> {
  try {
    const board = await apiFetch(`/slots/board?date=${date}`, {
      schema: slotBoardResponse,
      accessToken,
      ...privateNoStore(),
    });
    return { kind: 'ok', board, fetchedAt: now.toISOString() };
  } catch (error) {
    if (isApiError(error)) {
      if (error.code === 'NETWORK_ERROR' || error.status >= 500) return { kind: 'network' };
      if (error.status === 401) return { kind: 'unauthenticated' };
      if (error.status === 403) return { kind: 'forbidden' };
      if (error.code === 'VALIDATION_ERROR') return { kind: 'invalid' };
    }
    throw error;
  }
}
