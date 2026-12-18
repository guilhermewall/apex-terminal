import type { ReservationStatus } from '@apex/contracts';
import { type Either, right } from '@/core/either';
import type { Actor } from '@/core/types/actor';
import type {
  ReservationDetails,
  ReservationDetailsReader,
} from '../repositories/reservation-details.reader';

export interface ListReservationsInput {
  /** Qualquer papel autenticado pode listar; o presenter mascara por papel depois. */
  actor: Actor;
  status?: ReservationStatus;
  date?: string;
  slotId?: string;
  page: number;
  pageSize: number;
}

export type ListReservationsOutput = Either<
  never,
  { items: ReservationDetails[]; total: number; page: number; pageSize: number }
>;

export class ListReservationsUseCase {
  constructor(private readonly details: ReservationDetailsReader) {}

  async execute(input: ListReservationsInput): Promise<ListReservationsOutput> {
    const { items, total } = await this.details.list({
      status: input.status,
      date: input.date,
      slotId: input.slotId,
      page: input.page,
      pageSize: input.pageSize,
    });
    return right({ items, total, page: input.page, pageSize: input.pageSize });
  }
}
