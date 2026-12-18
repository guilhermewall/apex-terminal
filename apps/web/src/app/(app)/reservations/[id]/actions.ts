'use server';

import { reservationResponse, uuid } from '@apex/contracts';
import {
  type ActionResult,
  readCancelReason,
  rejectedNotice,
  reservationPath,
} from '@/lib/reservations/detail';
import {
  apiMutation,
  type MutationRequest,
  RESERVATION_TRANSITION,
  revalidateReservation,
} from '@/lib/reservations/mutations';

/**
 * Uma transição (confirmar, check-in, concluir, cancelar) contra a API, pelo núcleo comum
 * (`apiMutation`, que também serve ao painel do admin de slots). Sucesso revalida detalhe,
 * listagem e slots: a resposta da action já traz a tela nova (status e histórico). Erro vira
 * banner com a mensagem da API; em 409/422/404 a reserva também é relida, porque o que o usuário
 * via mudou (ex.: confirmada em outra aba, horário começou). 401 vai para o login "expirado" e
 * volta ao detalhe.
 */
async function transition<T>(
  id: string,
  request: MutationRequest<T>,
  onSuccess: (data: T) => ActionResult = () => ({ ok: true }),
): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) {
    return { ok: false, banner: { tone: 'error', title: 'Reserva não encontrada.' } };
  }
  const outcome = await apiMutation(request, {
    back: reservationPath(id),
    revalidate: () => revalidateReservation(id),
  });
  return outcome.ok ? onSuccess(outcome.data) : { ok: false, banner: outcome.banner };
}

/** PENDING → CONFIRMED. Os outros pedidos do horário são recusados (R12): o aviso diz quantos. */
export async function confirmAction(id: string): Promise<ActionResult> {
  return transition(id, RESERVATION_TRANSITION.confirm(id), ({ code, rejectedCount }) => {
    const notice = rejectedNotice(code, rejectedCount);
    return notice ? { ok: true, banner: { tone: 'info', title: notice } } : { ok: true };
  });
}

/** CONFIRMED → CHECKED_IN (abre 2 h antes do início e fecha no fim do horário). */
export async function checkInAction(id: string): Promise<ActionResult> {
  return transition(id, RESERVATION_TRANSITION['check-in'](id));
}

/** CHECKED_IN → COMPLETED. */
export async function completeAction(id: string): Promise<ActionResult> {
  return transition(id, RESERVATION_TRANSITION.complete(id));
}

/**
 * Cancelamento com motivo opcional (até 300 caracteres, o mesmo schema da API). Assinatura de
 * `useActionState`: `(id, estado anterior, formData)`.
 */
export async function cancelAction(
  id: string,
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const reason = readCancelReason(formData);
  if (!reason.ok) return { ok: false, fieldError: reason.error };
  return transition(id, {
    path: `/reservations/${id}`,
    method: 'DELETE',
    schema: reservationResponse.pick({ id: true, status: true }),
    body: reason.body,
  });
}
