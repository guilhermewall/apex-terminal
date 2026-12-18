import { type Either, left, right } from '@/core/either';
import type { DateProvider } from '@/core/ports/date-provider';
import type {
  SlotAvailabilityReader,
  SlotWithAvailability,
} from '../repositories/slot-availability.reader';
import { SlotNotFoundError } from './errors/slot-not-found.error';

export interface GetPublicSlotInput {
  slotId: string;
}

export type GetPublicSlotOutput = Either<SlotNotFoundError, SlotWithAvailability>;

/**
 * Consulta pública de um slot pelo id (o login e a nova reserva conhecem só o id).
 * Slot removido ou inexistente: SlotNotFoundError. Slot que já começou continua visível, com
 * `available: false`, para a tela ainda mostrar o que a pessoa ia reservar.
 */
export class GetPublicSlotUseCase {
  constructor(
    private readonly availability: SlotAvailabilityReader,
    private readonly dates: DateProvider,
  ) {}

  async execute(input: GetPublicSlotInput): Promise<GetPublicSlotOutput> {
    const found = await this.availability.findById(input.slotId, this.dates.now());
    if (!found) return left(new SlotNotFoundError());
    return right(found);
  }
}
