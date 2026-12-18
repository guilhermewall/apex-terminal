'use server';

import { slotSummary } from '@apex/contracts';
import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect, RedirectType } from 'next/navigation';
import { z } from 'zod';
import { ADMIN_SLOTS_PATH, boardHref, noteHref } from '@/lib/admin/board-query';
import {
  type AdminActionResult,
  MAP_REFRESHED,
  readCreateSlot,
  readReservationTarget,
  readSlotTarget,
  REMOVE_BLOCKED,
} from '@/lib/admin/mutations';
import {
  apiMutation,
  type MutationOutcome,
  type MutationRequest,
  RESERVATION_TRANSITION,
  revalidateReservation,
} from '@/lib/reservations/mutations';

/**
 * Mutações do painel contextual do admin de slots (Tarefa 8), na assinatura de `useActionState`.
 * Todas passam pelo núcleo comum com o Detalhe (`apiMutation`: sessão, token, sem cache
 * compartilhado, um mapeamento de erro só). A action só exige uma sessão; quem decide o papel é a
 * API (403 vira banner). Os campos chegam de inputs escondidos e são conferidos antes da chamada.
 *
 * Depois do sucesso:
 * - criar, remover e confirmar trocam o painel: `redirect` (replace) para o estado novo, que a
 *   página lê da URL. Remover e confirmar levam o aviso efêmero (`?note=`), que o painel mostra
 *   e `NoteCleanup` tira da barra de endereço;
 * - check-in e concluir ficam no mesmo slot: a revalidação já devolve a página nova.
 * Todas revalidam a tag `slots` (página pública) e `/admin/slots`; as de reserva também
 * `/reservations` e `/reservations/{id}`.
 */

function revalidateBoard() {
  revalidateTag('slots');
  revalidatePath(ADMIN_SLOTS_PATH);
}

function revalidateBoardAndReservation(id: string) {
  revalidateReservation(id);
  revalidatePath(ADMIN_SLOTS_PATH);
}

const invalid = (title: string): AdminActionResult => ({
  ok: false,
  banner: { tone: 'error', title },
});

const failed = (outcome: Extract<MutationOutcome<unknown>, { ok: false }>): AdminActionResult => ({
  ok: false,
  banner: outcome.banner,
  refresh: outcome.refresh,
  code: outcome.code,
});

/** "Criar slot": `POST /slots`; o painel passa a ser o do slot criado (livre). */
export async function createSlotAction(
  _prev: AdminActionResult,
  formData: FormData,
): Promise<AdminActionResult> {
  const input = readCreateSlot(formData);
  if (!input.ok) return invalid(input.message);
  const outcome = await apiMutation(
    { path: '/slots', method: 'POST', schema: slotSummary, body: input.body },
    {
      back: boardHref(input.date, input.selection),
      revalidate: revalidateBoard,
      refreshDetail: MAP_REFRESHED,
    },
  );
  if (!outcome.ok) return failed(outcome);
  redirect(boardHref(input.date, { kind: 'slot', slotId: outcome.data.id }), RedirectType.replace);
}

/**
 * "Remover slot": `DELETE /slots/:id` (204). O painel volta ao novo slot com o mesmo recurso,
 * início e fim, e a nota verde (AdminSlots.dc.html:328). Slot com reservas ativas (409
 * SLOT_HAS_RESERVATIONS) mostra o banner literal do tweak `removerFalha` (:164).
 */
export async function removeSlotAction(
  _prev: AdminActionResult,
  formData: FormData,
): Promise<AdminActionResult> {
  const target = readSlotTarget(formData);
  if (!target.ok) return invalid(target.message);
  const { date, slotId, resourceId, start, end } = target;
  const outcome = await apiMutation(
    { path: `/slots/${slotId}`, method: 'DELETE', schema: z.undefined() },
    {
      back: boardHref(date, { kind: 'slot', slotId }),
      revalidate: revalidateBoard,
      refreshDetail: MAP_REFRESHED,
    },
  );
  if (!outcome.ok) {
    if (outcome.code !== 'SLOT_HAS_RESERVATIONS') return failed(outcome);
    return { ...failed(outcome), banner: { tone: 'error', title: REMOVE_BLOCKED } };
  }
  redirect(
    noteHref(boardHref(date, { kind: 'new', resourceId, start, end }), { kind: 'removed' }),
    RedirectType.replace,
  );
}

/** Uma transição de reserva a partir do painel, no slot `slotId` do dia `date`. */
async function reservationTransition<T>(
  formData: FormData,
  request: (reservationId: string) => MutationRequest<T>,
): Promise<{ back: string | null; outcome: MutationOutcome<T> | null; result: AdminActionResult }> {
  const target = readReservationTarget(formData);
  if (!target.ok) return { back: null, outcome: null, result: invalid(target.message) };
  const back = boardHref(target.date, { kind: 'slot', slotId: target.slotId });
  const outcome = await apiMutation(request(target.reservationId), {
    back,
    revalidate: () => revalidateBoardAndReservation(target.reservationId),
    refreshDetail: MAP_REFRESHED,
  });
  return { back, outcome, result: outcome.ok ? { ok: true } : failed(outcome) };
}

/**
 * "Confirmar" um pedido do slot pendente (Foco de revisão 3). Sucesso: o painel vira a reserva
 * com "Reserva {código} confirmada." e os recusados (`rejectedCount` da API). Pedido já resolvido
 * por outra pessoa: 409/422 viram o banner do mapeamento comum, e o board é relido.
 */
export async function confirmRequestAction(
  _prev: AdminActionResult,
  formData: FormData,
): Promise<AdminActionResult> {
  const { back, outcome, result } = await reservationTransition(
    formData,
    RESERVATION_TRANSITION.confirm,
  );
  if (!outcome?.ok || !back) return result;
  redirect(
    noteHref(back, { kind: 'confirmed', rejected: outcome.data.rejectedCount }),
    RedirectType.replace,
  );
}

/** "Fazer check-in" (confirmada → check-in feito). */
export async function checkInAction(
  _prev: AdminActionResult,
  formData: FormData,
): Promise<AdminActionResult> {
  return (await reservationTransition(formData, RESERVATION_TRANSITION['check-in'])).result;
}

/** "Concluir atendimento" (check-in feito → concluída). */
export async function completeAction(
  _prev: AdminActionResult,
  formData: FormData,
): Promise<AdminActionResult> {
  return (await reservationTransition(formData, RESERVATION_TRANSITION.complete)).result;
}
