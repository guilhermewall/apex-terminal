import { z } from 'zod';

/** Ticket de uso único (30 s) que troca o access token por um stream SSE sem expor o token ao navegador. */
export const realtimeTicketResponseSchema = z.object({
  ticket: z.string(),
  expiresAt: z.iso.datetime(),
});
export type RealtimeTicketResponse = z.infer<typeof realtimeTicketResponseSchema>;

/** Tipos de evento que o stream SSE entrega (os eventos de domínio de reserva e de slot). */
export const realtimeEventTypes = [
  'reservation.created',
  'reservation.confirmed',
  'reservation.checked_in',
  'reservation.completed',
  'reservation.cancelled',
  'slot.created',
  'slot.removed',
] as const;

/**
 * Payload de cada `data:` do stream SSE. Só tipo, ids e hora, nada de dado pessoal: o cliente
 * reage com um refresh e busca os dados pelo caminho autenticado de sempre.
 */
export const realtimeEventSchema = z.object({
  type: z.enum(realtimeEventTypes),
  slotId: z.uuid(),
  reservationId: z.uuid().nullable(),
  occurredAt: z.iso.datetime(),
});
export type RealtimeEvent = z.infer<typeof realtimeEventSchema>;

/**
 * Query de `GET /events/stream`. O ticket é opcional aqui de propósito: ausente, vencido ou
 * repetido, a resposta é sempre 401 (nunca 422), então quem decide é o controller.
 */
export const realtimeStreamQuery = z.object({
  ticket: z.string().optional(),
});
export type RealtimeStreamQuery = z.infer<typeof realtimeStreamQuery>;

/** Tags do cache público do web que a API pode invalidar (lista fechada do webhook `/api/revalidate`). */
export const webCacheTags = ['slots', 'resources'] as const;
export const webCacheTag = z.enum(webCacheTags);
export type WebCacheTag = z.infer<typeof webCacheTag>;

/** Corpo do webhook `POST /api/revalidate` (API → web). Lista fechada: nunca um "limpa tudo". */
export const revalidateRequestSchema = z.object({
  tags: z.array(webCacheTag).min(1).max(2),
});
export type RevalidateRequest = z.infer<typeof revalidateRequestSchema>;
