import type { ReservationStatus } from './enums';

/**
 * R1: ocupar o slot = CONFIRMED, CHECKED_IN ou COMPLETED. Única fonte da regra, compartilhada
 * por reservations (conflito e "perdedoras"), slots (disponibilidade e painel) e a web (painel).
 */
export const OCCUPYING_STATUSES = [
  'CONFIRMED',
  'CHECKED_IN',
  'COMPLETED',
] as const satisfies readonly ReservationStatus[];

export type OccupyingStatus = (typeof OCCUPYING_STATUSES)[number];

export function occupiesSlot(status: ReservationStatus): status is OccupyingStatus {
  return (OCCUPYING_STATUSES as readonly ReservationStatus[]).includes(status);
}
