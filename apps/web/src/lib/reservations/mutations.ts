import 'server-only';
import { confirmReservationResponse, reservationResponse } from '@apex/contracts';
import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect, unstable_rethrow } from 'next/navigation';
import type { ZodType } from 'zod';
import { privateNoStore } from '@/lib/api/cache-policy';
import { type ApiErrorCode, isApiError } from '@/lib/api/errors';
import { apiFetch } from '@/lib/api/server';
import { loginRedirect } from '@/lib/auth/middleware-decision';
import { getSession } from '@/lib/auth/session';
import { type DetailBanner, describeActionFailure, reservationPath } from './detail';

/**
 * Núcleo das mutações do BFF, comum às actions do Detalhe da reserva e às do painel do admin de
 * slots: confere a sessão (sem ela, login "expirado" voltando a `back`), chama a API com o token
 * e sem cache compartilhado, e traduz o erro por um mapeamento só (`describeActionFailure`).
 * - sucesso: `revalidate()` e os dados da resposta;
 * - 409/422/404: banner com a mensagem da API, `refresh: true` e `revalidate()` (o que o usuário
 *   via mudou: a tela relida mostra a situação de agora);
 * - 403, 400, rede, 5xx: banner, sem revalidar;
 * - 401: login "expirado" voltando a `back`.
 * A autorização é da API (403 para quem não pode); aqui só se exige uma sessão.
 */
export type MutationRequest<T> = {
  path: string;
  method: 'POST' | 'PATCH' | 'DELETE';
  schema: ZodType<T>;
  body?: unknown;
};

export type MutationOutcome<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      banner: DetailBanner;
      refresh: boolean;
      code: ApiErrorCode;
      /** Só no modo `report`: o login "expirado" voltando a `back`, para o cliente navegar. */
      login?: string;
    };

const SESSION_EXPIRED: DetailBanner = {
  tone: 'error',
  title: 'Sua sessão expirou. Entre novamente para continuar.',
};

export async function apiMutation<T>(
  request: MutationRequest<T>,
  options: {
    back: string;
    revalidate: () => void;
    refreshDetail?: string;
    /**
     * Sem sessão ou 401: `redirect` (Server Actions, o padrão) ou `report` (rotas do BFF, que
     * respondem JSON: o login vai no resultado e o cliente navega).
     */
    unauthenticated?: 'redirect' | 'report';
  },
): Promise<MutationOutcome<T>> {
  const expired = (): MutationOutcome<T> => {
    const login = loginRedirect(options.back, true);
    if (options.unauthenticated !== 'report') redirect(login);
    return { ok: false, banner: SESSION_EXPIRED, refresh: false, code: 'UNAUTHENTICATED', login };
  };
  const session = await getSession();
  if (!session) return expired();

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
    const failure = describeActionFailure(error, options.refreshDetail);
    if (failure.kind === 'unauthenticated') return expired();
    if (failure.refresh) options.revalidate();
    return { ok: false, banner: failure.banner, refresh: failure.refresh, code: error.code };
  }

  options.revalidate();
  return { ok: true, data };
}

const confirmedSchema = confirmReservationResponse.pick({ code: true, rejectedCount: true });
const transitionSchema = reservationResponse.pick({ id: true, status: true });

/** As transições de status que o Detalhe e o painel do admin disparam (o cancelamento é do Detalhe). */
export const RESERVATION_TRANSITION = {
  confirm: (id: string) => ({
    path: `/reservations/${id}/confirm`,
    method: 'PATCH' as const,
    schema: confirmedSchema,
  }),
  'check-in': (id: string) => ({
    path: `/reservations/${id}/checkin`,
    method: 'PATCH' as const,
    schema: transitionSchema,
  }),
  complete: (id: string) => ({
    path: `/reservations/${id}/complete`,
    method: 'PATCH' as const,
    schema: transitionSchema,
  }),
};

/** O que muda depois de uma transição: o detalhe, a listagem e os horários livres (cache público). */
export function revalidateReservation(id: string) {
  revalidatePath('/reservations');
  revalidatePath(reservationPath(id));
  revalidateTag('slots');
}
