import { z } from 'zod';
import { isoDateTime, localDate, paginationQuery, uuid } from './common';
import { ActorKind, ReservationStatus } from './enums';
import { passengerInput } from './passenger';
import { resourceResponse } from './resources';
import { slotResponse } from './slots';

export const createReservationBody = z.object({
  slotId: uuid,
  partySize: z
    .number({ error: 'O número de pessoas precisa ser um número.' })
    .int({ error: 'O número de pessoas precisa ser inteiro.' })
    .min(1, { error: 'O mínimo é 1 pessoa.' })
    .max(50, { error: 'O máximo é 50 pessoas.' })
    .optional(),
  passenger: passengerInput,
  notes: z
    .string()
    .max(500, { error: 'As observações podem ter no máximo 500 caracteres.' })
    .optional(),
});
export type CreateReservationBody = z.infer<typeof createReservationBody>;

export const listReservationsQuery = paginationQuery.extend({
  status: ReservationStatus.optional(),
  date: localDate.optional(),
  slotId: uuid.optional(),
});
export type ListReservationsQuery = z.infer<typeof listReservationsQuery>;

export const cancelReservationBody = z.object({
  /** Normalizado aqui: sem espaços nas pontas, e em branco vira ausente. */
  reason: z
    .string()
    .trim()
    .max(300, { error: 'O motivo pode ter no máximo 300 caracteres.' })
    .transform((value) => value || undefined)
    .optional(),
});
export type CancelReservationBody = z.infer<typeof cancelReservationBody>;

export const reservationResponse = z.object({
  id: z.string(),
  code: z.string(),
  status: ReservationStatus,
  isExpired: z.boolean(),
  partySize: z.number().nullable(),
  notes: z.string().nullable(),
  passenger: z.object({
    fullName: z.string(),
    /** Já mascarado pelo servidor. */
    document: z.string(),
    email: z.string(),
    aircraftRegistration: z.string().nullable(),
  }),
  slot: slotResponse,
  resource: resourceResponse,
  createdBy: z.object({ id: z.string(), name: z.string() }),
  cancellationReason: z.string().nullable(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  confirmedAt: isoDateTime.nullable(),
  checkedInAt: isoDateTime.nullable(),
  completedAt: isoDateTime.nullable(),
  cancelledAt: isoDateTime.nullable(),
});
export type ReservationResponse = z.infer<typeof reservationResponse>;

export const confirmReservationResponse = reservationResponse.extend({
  rejectedCount: z.number(),
});
export type ConfirmReservationResponse = z.infer<typeof confirmReservationResponse>;

export const reservationHistoryResponse = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      fromStatus: ReservationStatus.nullable(),
      toStatus: ReservationStatus,
      actor: z.object({ id: z.string(), name: z.string() }).nullable(),
      actorKind: ActorKind,
      reason: z.string().nullable(),
      occurredAt: isoDateTime,
    }),
  ),
});
export type ReservationHistoryResponse = z.infer<typeof reservationHistoryResponse>;
