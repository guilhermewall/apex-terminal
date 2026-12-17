import { type Either, left, right } from '@/core/either';
import type { Actor } from '@/core/types/actor';
import type {
  HistoryEntry,
  ReservationHistoryRepository,
} from '../repositories/reservation-history.repository';
import type { ReservationsRepository } from '../repositories/reservations.repository';
import { ReservationNotFoundError } from './errors/reservation-not-found.error';

export interface GetReservationHistoryInput {
  actor: Actor;
  reservationId: string;
}

export type GetReservationHistoryOutput = Either<
  ReservationNotFoundError,
  { entries: HistoryEntry[] }
>;

export class GetReservationHistoryUseCase {
  constructor(
    private readonly reservations: ReservationsRepository,
    private readonly history: ReservationHistoryRepository,
  ) {}

  async execute(input: GetReservationHistoryInput): Promise<GetReservationHistoryOutput> {
    if (!(await this.reservations.findById(input.reservationId))) {
      return left(new ReservationNotFoundError());
    }
    return right({ entries: await this.history.listByReservation(input.reservationId) });
  }
}
