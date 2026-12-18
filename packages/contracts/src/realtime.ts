import { z } from 'zod';

/** Ticket de uso único (30 s) que troca o access token por um stream SSE sem expor o token ao navegador. */
export const realtimeTicketResponseSchema = z.object({
  ticket: z.string(),
  expiresAt: z.iso.datetime(),
});
export type RealtimeTicketResponse = z.infer<typeof realtimeTicketResponseSchema>;
