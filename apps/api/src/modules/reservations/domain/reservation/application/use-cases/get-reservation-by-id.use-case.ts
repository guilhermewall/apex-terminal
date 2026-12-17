import { type Either, left, right } from '@/core/either';
import type { Actor } from '@/core/types/actor';
import type {
  ReservationDetails,
  ReservationDetailsReader,
} from '../repositories/reservation-details.reader';
import { ReservationNotFoundError } from './errors/reservation-not-found.error';

export interface GetReservationByIdInput {
  actor: Actor;
  id: string;
}

export type GetReservationByIdOutput = Either<
  ReservationNotFoundError,
  { details: ReservationDetails }
>;

export class GetReservationByIdUseCase {
  constructor(private readonly details: ReservationDetailsReader) {}

  async execute(input: GetReservationByIdInput): Promise<GetReservationByIdOutput> {
    const found = await this.details.findById(input.id);
    if (!found) return left(new ReservationNotFoundError());
    return right({ details: found });
  }
}
