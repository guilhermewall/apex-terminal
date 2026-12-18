'use server';

import { localDate, reservationResponse } from '@apex/contracts';
import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect, unstable_rethrow } from 'next/navigation';
import { privateNoStore } from '@/lib/api/cache-policy';
import { isApiError } from '@/lib/api/errors';
import { apiFetch } from '@/lib/api/server';
import { loginRedirect } from '@/lib/auth/middleware-decision';
import { getSession } from '@/lib/auth/session';
import { toLocalDate } from '@/lib/format/datetime';
import { fetchDaySlots, fetchSlot } from '@/lib/reservations/new-data';
import {
  type CreateState,
  type DaySlots,
  describeCreateFailure,
  describeLostSlot,
  NEW_RESERVATION_PATH,
  readCreateForm,
  validateCreate,
} from '@/lib/reservations/new-reservation';

/** O formato que a API aceita no header (idempotency.interceptor.ts). */
const KEY_FORMAT = /^[A-Za-z0-9_-]{8,128}$/;

/**
 * Depois de um horário perdido (409 e afins): o motivo exato (`GET /slots/:id`) para o banner do
 * protótipo e os horários do dia relidos sem cache. Se a leitura falhar, fica o banner da API.
 */
async function lostSlotContext(slotId: string, formDate: string, now: Date) {
  try {
    const slot = await fetchSlot(slotId, { fresh: true });
    const date = slot
      ? toLocalDate(slot.startsAt)
      : localDate.safeParse(formDate).success
        ? formDate
        : null;
    const daySlots: DaySlots | undefined = date
      ? await fetchDaySlots(date, now, { fresh: true })
      : undefined;
    return { copy: describeLostSlot(slot, now, 'submit'), daySlots };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

/**
 * Cria a reserva (Server Action do formulário). Valida com o mesmo `createReservationBody` do
 * client; chama POST /reservations com o token do cookie e a `Idempotency-Key` do campo oculto,
 * gerada uma vez por montagem do formulário: um duplo envio com os mesmos dados devolve a mesma
 * reserva. A chave só muda depois de uma resposta definitiva da API (ver `describeCreateFailure`).
 * Sucesso: revalida slots e a listagem e vai para o detalhe.
 */
export async function createReservationAction(
  prev: CreateState,
  formData: FormData,
): Promise<CreateState> {
  const form = readCreateForm(formData);
  const { values } = form;
  const idempotencyKey = KEY_FORMAT.test(form.idempotencyKey)
    ? form.idempotencyKey
    : KEY_FORMAT.test(prev.idempotencyKey)
      ? prev.idempotencyKey
      : crypto.randomUUID();

  const checked = validateCreate(values);
  if (!checked.ok) return { idempotencyKey, fieldErrors: checked.fieldErrors, values };

  const session = await getSession();
  if (!session) redirect(loginRedirect(NEW_RESERVATION_PATH, true));

  let id: string;
  try {
    const created = await apiFetch('/reservations', {
      method: 'POST',
      body: checked.body,
      schema: reservationResponse.pick({ id: true }),
      accessToken: session.accessToken,
      idempotencyKey,
      ...privateNoStore(),
    });
    id = created.id;
  } catch (error) {
    unstable_rethrow(error);
    if (!isApiError(error)) throw error;
    const failure = describeCreateFailure(error);
    if (failure.kind === 'unauthenticated') redirect(loginRedirect(NEW_RESERVATION_PATH, true));

    const state: CreateState = {
      idempotencyKey: failure.rotateKey ? crypto.randomUUID() : idempotencyKey,
      values,
      ...(failure.fieldErrors && { fieldErrors: failure.fieldErrors }),
      ...(failure.banner && { banner: failure.banner }),
    };
    if (failure.slotLost) {
      // A lista pública em cache ainda mostra o horário como livre.
      revalidateTag('slots');
      const context = await lostSlotContext(checked.body.slotId, form.date, new Date());
      if (context && state.banner) state.banner = { ...state.banner, ...context.copy };
      if (context?.daySlots) state.daySlots = context.daySlots;
    }
    return state;
  }

  revalidateTag('slots');
  revalidatePath('/reservations');
  redirect(`/reservations/${encodeURIComponent(id)}`);
}

/**
 * Horários de outro dia sem navegar: trocar o dia não pode desmontar o formulário (o que já foi
 * digitado fica) nem passar por uma navegação RSC (ver o comentário da página).
 */
export async function loadDaySlotsAction(
  date: string,
): Promise<{ ok: true; day: DaySlots } | { ok: false }> {
  if (!localDate.safeParse(date).success) return { ok: false };
  if (!(await getSession())) return { ok: false };
  try {
    return { ok: true, day: await fetchDaySlots(date, new Date()) };
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false };
  }
}
