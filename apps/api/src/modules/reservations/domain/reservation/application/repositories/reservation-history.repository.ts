import type { ReservationStatus } from '@apex/contracts';

export type HistoryEntry = {
  id: string;
  fromStatus: ReservationStatus | null;
  toStatus: ReservationStatus;
  actor: { id: string; name: string } | null;
  actorKind: 'USER' | 'SYSTEM';
  reason: string | null;
  occurredAt: Date;
};

export type NewHistoryEntry = Omit<HistoryEntry, 'id' | 'actor'> & {
  reservationId: string;
  actorId: string | null;
};

export abstract class ReservationHistoryRepository {
  abstract append(entry: NewHistoryEntry): Promise<void>;
  /** Ordem cronológica (`occurredAt` asc). */
  abstract listByReservation(reservationId: string): Promise<HistoryEntry[]>;
}
