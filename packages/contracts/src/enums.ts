import { z } from 'zod';

export const Role = z.enum(['ADMIN', 'AGENT', 'VIEWER']);
export type Role = z.infer<typeof Role>;

export const ReservationStatus = z.enum([
  'PENDING',
  'CONFIRMED',
  'CHECKED_IN',
  'COMPLETED',
  'CANCELLED',
]);
export type ReservationStatus = z.infer<typeof ReservationStatus>;

export const ResourceType = z.enum([
  'VIP_LOUNGE',
  'GATE',
  'HANGAR',
  'FUEL',
  'CATERING',
  'HANDLING',
]);
export type ResourceType = z.infer<typeof ResourceType>;

export const SlotBoardStatus = z.enum([
  'FREE',
  'PENDING',
  'CONFIRMED',
  'CHECKED_IN',
  'COMPLETED',
  'CANCELLED',
]);
export type SlotBoardStatus = z.infer<typeof SlotBoardStatus>;

/** Por que uma reserva foi cancelada: ação de um usuário ou perda da disputa pelo slot (R12). */
export const CancellationCause = z.enum(['USER', 'SLOT_CONFLICT']);
export type CancellationCause = z.infer<typeof CancellationCause>;

export const ActorKind = z.enum(['USER', 'SYSTEM']);
export type ActorKind = z.infer<typeof ActorKind>;
