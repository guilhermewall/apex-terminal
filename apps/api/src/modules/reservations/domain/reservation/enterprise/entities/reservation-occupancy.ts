import type { ReservationStatus } from '@apex/contracts';

/** R1: ocupar o slot = CONFIRMED, CHECKED_IN ou COMPLETED. Única fonte da regra. */
export const OCCUPYING_STATUSES = ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'] as const;

export type OccupyingStatus = (typeof OCCUPYING_STATUSES)[number];

export function occupiesSlot(status: ReservationStatus): status is OccupyingStatus {
  return (OCCUPYING_STATUSES as readonly ReservationStatus[]).includes(status);
}
