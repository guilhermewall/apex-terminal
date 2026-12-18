import { z } from 'zod';
import { isoDateTime, localDate, uuid } from './common';
import { ResourceType, SlotBoardStatus } from './enums';
import { resourceResponse } from './resources';

export const listSlotsQuery = z.object({
  date: localDate,
  resourceType: ResourceType.optional(),
  resourceId: uuid.optional(),
  partySize: z.coerce
    .number({ error: 'O número de pessoas precisa ser um número.' })
    .int({ error: 'O número de pessoas precisa ser inteiro.' })
    .min(1, { error: 'O mínimo é 1 pessoa.' })
    .max(50, { error: 'O máximo é 50 pessoas.' })
    .optional(),
  /** `free` (padrão) só os livres; `all` inclui os já ocupados, marcados com `available: false`. */
  availability: z.enum(['free', 'all']).default('free'),
});
export type ListSlotsQuery = z.infer<typeof listSlotsQuery>;

/** O slot em si (criação e embutido na reserva): "disponível" não tem sentido ali. */
export const slotSummary = z.object({
  id: z.string(),
  resourceId: z.string(),
  startsAt: isoDateTime,
  endsAt: isoDateTime,
});
export type SlotSummary = z.infer<typeof slotSummary>;

/** Slot na consulta pública. `available` é o único dado de reservas: a API nunca expõe quem reservou. */
export const slotResponse = slotSummary.extend({ available: z.boolean() });
export type SlotResponse = z.infer<typeof slotResponse>;

export const publicSlotResponse = slotResponse.extend({ resource: resourceResponse });
export type PublicSlotResponse = z.infer<typeof publicSlotResponse>;

export const slotBoardQuery = z.object({ date: localDate });
export type SlotBoardQuery = z.infer<typeof slotBoardQuery>;

export const slotBoardResponse = z.object({
  date: z.string(),
  resources: z.array(
    z.object({
      resource: resourceResponse,
      slots: z.array(
        z.object({
          id: z.string(),
          startsAt: isoDateTime,
          endsAt: isoDateTime,
          status: SlotBoardStatus,
          pendingCount: z.number(),
          reservationId: z.string().nullable(),
          createdAt: isoDateTime,
          createdBy: z.object({ id: z.string(), name: z.string() }),
        }),
      ),
    }),
  ),
});
export type SlotBoardResponse = z.infer<typeof slotBoardResponse>;

export const createSlotBody = z
  .object({
    resourceId: uuid,
    startsAt: isoDateTime,
    endsAt: isoDateTime,
  })
  .refine((value) => new Date(value.endsAt).getTime() > new Date(value.startsAt).getTime(), {
    error: 'O fim precisa ser depois do início.',
    path: ['endsAt'],
  });
export type CreateSlotBody = z.infer<typeof createSlotBody>;
