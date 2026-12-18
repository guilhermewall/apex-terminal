import 'server-only';
import { paginated, reservationResponse, type SlotBoardResponse } from '@apex/contracts';
import { unstable_rethrow } from 'next/navigation';
import { privateNoStore } from '@/lib/api/cache-policy';
import { isApiError } from '@/lib/api/errors';
import { apiFetch } from '@/lib/api/server';
import type { BoardSelection } from './board-query';
import {
  freePanel,
  newPanel,
  type PanelModel,
  pendingPanel,
  reservationPanel,
  type SlotContext,
  slotContext,
  unavailablePanel,
} from './panel';

/** Pedidos de um slot numa página só (o máximo do contrato `paginationQuery`). */
const PENDING_PAGE_SIZE = 50;

const pendingList = paginated(reservationResponse);

export type PanelResult = PanelModel | { kind: 'unauthenticated' };

/**
 * Dados do painel contextual da seleção (Tarefa 7). Só o que o board não traz vai à API, sempre
 * com o token do ADMIN e sem cache compartilhado:
 * - pendente: `GET /reservations?slotId=&status=PENDING&pageSize=50` (os filtros de
 *   `listReservationsQuery`);
 * - confirmado, check-in, concluído, cancelado: `GET /reservations/:id` com o `reservationId` do
 *   board (o board não traz código nem passageiro, R8);
 * - novo slot, livre e sem seleção: nada, o board basta.
 * Uma falha aqui nunca derruba o mapa: vira o painel `unavailable` (rede, 5xx, 404, inesperado).
 * Só o 401 sobe, para a página mandar ao login como faz com o board.
 */
export async function loadPanel(
  selection: BoardSelection,
  board: SlotBoardResponse,
  session: { accessToken: string },
  options: { focusResourceId?: string | null; now?: Date } = {},
): Promise<PanelResult> {
  const now = options.now ?? new Date();
  if (selection.kind !== 'slot') return newPanel(board, selection, { ...options, now });
  const ctx = slotContext(board, selection.slotId, now);
  // A página já reconcilia a seleção com o board; se ainda assim não estiver lá, o padrão.
  if (!ctx) return newPanel(board, { kind: 'none' }, { ...options, now });

  const { slot } = ctx;
  if (slot.status === 'FREE') return freePanel(ctx);
  if (slot.status === 'PENDING') {
    return attempt(ctx, async () => {
      const query = new URLSearchParams({
        slotId: slot.id,
        status: 'PENDING',
        pageSize: String(PENDING_PAGE_SIZE),
      });
      const list = await apiFetch(`/reservations?${query.toString()}`, {
        schema: pendingList,
        accessToken: session.accessToken,
        ...privateNoStore(),
      });
      return pendingPanel(ctx, { items: list.data, total: list.meta.total });
    });
  }
  const { reservationId } = slot;
  if (!reservationId) return unavailablePanel(ctx, 'not-found');
  return attempt(ctx, async () => {
    const reservation = await apiFetch(`/reservations/${encodeURIComponent(reservationId)}`, {
      schema: reservationResponse,
      accessToken: session.accessToken,
      ...privateNoStore(),
    });
    return reservationPanel(ctx, reservation);
  });
}

async function attempt(ctx: SlotContext, load: () => Promise<PanelModel>): Promise<PanelResult> {
  try {
    return await load();
  } catch (error) {
    unstable_rethrow(error);
    if (isApiError(error) && error.status === 401) return { kind: 'unauthenticated' };
    if (isApiError(error) && error.status === 404) return unavailablePanel(ctx, 'not-found');
    console.error('Painel do admin de slots: falha ao carregar os dados.', error);
    return unavailablePanel(ctx, 'network');
  }
}
