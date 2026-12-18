import 'server-only';
import {
  type ReservationHistoryResponse,
  reservationHistoryResponse,
  type ReservationResponse,
  reservationResponse,
  uuid,
} from '@apex/contracts';
import { unstable_rethrow } from 'next/navigation';
import { cache } from 'react';
import { privateNoStore } from '@/lib/api/cache-policy';
import { isApiError } from '@/lib/api/errors';
import { apiFetch } from '@/lib/api/server';
import { getSession } from '@/lib/auth/session';

export type ReservationResult =
  | { kind: 'ok'; reservation: ReservationResponse }
  | { kind: 'not-found' }
  /** Sem sessão, ou a API recusou o token (o middleware não renovou a tempo). */
  | { kind: 'unauthenticated' };

/**
 * A reserva do Detalhe. `cache()` faz uma chamada por request, compartilhada entre a página e o
 * `generateMetadata`. Dado com passageiro: só com token e nunca no cache compartilhado do Next.
 * Id que não é UUID não chega à API (ela responderia 422): é uma reserva que não existe.
 * Falha de rede ou 5xx propaga para o error boundary.
 */
export const getReservation = cache(async (id: string): Promise<ReservationResult> => {
  if (!uuid.safeParse(id).success) return { kind: 'not-found' };
  const session = await getSession();
  if (!session) return { kind: 'unauthenticated' };
  try {
    const reservation = await apiFetch(`/reservations/${id}`, {
      schema: reservationResponse,
      accessToken: session.accessToken,
      ...privateNoStore(),
    });
    return { kind: 'ok', reservation };
  } catch (error) {
    unstable_rethrow(error);
    if (isApiError(error) && error.status === 404) return { kind: 'not-found' };
    if (isApiError(error) && error.status === 401) return { kind: 'unauthenticated' };
    throw error;
  }
});

/**
 * Linha do tempo de status. Se falhar, o Detalhe continua de pé: `null` e a seção avisa.
 */
export async function getReservationHistory(
  id: string,
): Promise<ReservationHistoryResponse['items'] | null> {
  if (!uuid.safeParse(id).success) return null;
  const session = await getSession();
  if (!session) return null;
  try {
    const history = await apiFetch(`/reservations/${id}/history`, {
      schema: reservationHistoryResponse,
      accessToken: session.accessToken,
      ...privateNoStore(),
    });
    return history.items;
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}
