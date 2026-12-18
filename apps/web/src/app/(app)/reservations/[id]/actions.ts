'use server';

import {
  confirmReservationResponse,
  reservationResponse,
  uuid,
  type CancelReservationBody,
} from '@apex/contracts';
import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect, unstable_rethrow } from 'next/navigation';
import type { ZodType } from 'zod';
import { privateNoStore } from '@/lib/api/cache-policy';
import { isApiError } from '@/lib/api/errors';
import { apiFetch } from '@/lib/api/server';
import { loginRedirect } from '@/lib/auth/middleware-decision';
import { getSession } from '@/lib/auth/session';
import {
  type ActionResult,
  describeActionFailure,
  readCancelReason,
  rejectedNotice,
  reservationPath,
} from '@/lib/reservations/detail';

/** O que muda depois de uma transição: o detalhe, a listagem e os horários livres (cache público). */
function revalidateReservation(id: string) {
  revalidatePath('/reservations');
  revalidatePath(reservationPath(id));
  revalidateTag('slots');
}

/**
 * Uma transição (confirmar, check-in, concluir, cancelar) contra a API, com o token do cookie.
 * Sucesso revalida detalhe, listagem e slots: a resposta da action já traz a tela nova (status e
 * histórico). Erro vira banner com a mensagem da API; em 409/422/404 a reserva também é relida,
 * porque o que o usuário via mudou (ex.: confirmada em outra aba, horário começou). 401 vai para
 * o login "expirado" e volta ao detalhe.
 */
async function transition<T>(
  id: string,
  request: {
    path: string;
    method: 'PATCH' | 'DELETE';
    schema: ZodType<T>;
    body?: CancelReservationBody;
  },
  onSuccess: (data: T) => ActionResult = () => ({ ok: true }),
): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) {
    return { ok: false, banner: { tone: 'error', title: 'Reserva não encontrada.' } };
  }
  const back = reservationPath(id);
  const session = await getSession();
  if (!session) redirect(loginRedirect(back, true));

  let data: T;
  try {
    data = await apiFetch(request.path, {
      method: request.method,
      schema: request.schema,
      accessToken: session.accessToken,
      ...(request.body !== undefined && { body: request.body }),
      ...privateNoStore(),
    });
  } catch (error) {
    unstable_rethrow(error);
    if (!isApiError(error)) throw error;
    const failure = describeActionFailure(error);
    if (failure.kind === 'unauthenticated') redirect(loginRedirect(back, true));
    if (failure.refresh) revalidateReservation(id);
    return { ok: false, banner: failure.banner };
  }

  revalidateReservation(id);
  return onSuccess(data);
}

const confirmedSchema = confirmReservationResponse.pick({ code: true, rejectedCount: true });
const transitionSchema = reservationResponse.pick({ id: true, status: true });

/** PENDING → CONFIRMED. Os outros pedidos do horário são recusados (R12): o aviso diz quantos. */
export async function confirmAction(id: string): Promise<ActionResult> {
  return transition(
    id,
    { path: `/reservations/${id}/confirm`, method: 'PATCH', schema: confirmedSchema },
    ({ code, rejectedCount }) => {
      const notice = rejectedNotice(code, rejectedCount);
      return notice ? { ok: true, banner: { tone: 'info', title: notice } } : { ok: true };
    },
  );
}

/** CONFIRMED → CHECKED_IN (abre 2 h antes do início e fecha no fim do horário). */
export async function checkInAction(id: string): Promise<ActionResult> {
  return transition(id, {
    path: `/reservations/${id}/checkin`,
    method: 'PATCH',
    schema: transitionSchema,
  });
}

/** CHECKED_IN → COMPLETED. */
export async function completeAction(id: string): Promise<ActionResult> {
  return transition(id, {
    path: `/reservations/${id}/complete`,
    method: 'PATCH',
    schema: transitionSchema,
  });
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
    schema: transitionSchema,
    body: reason.body,
  });
}
