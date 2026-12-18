import type { ResourceType } from '@apex/contracts';
import { type Either, right } from '@/core/either';
import type { DateProvider } from '@/core/ports/date-provider';
import type {
  SlotAvailabilityReader,
  SlotWithAvailability,
} from '../repositories/slot-availability.reader';

export interface ListAvailableSlotsInput {
  date: string;
  resourceType?: ResourceType;
  resourceId?: string;
  partySize?: number;
  /** Padrão `free`. */
  availability?: 'free' | 'all';
}

export type ListAvailableSlotsOutput = Either<never, { items: SlotWithAvailability[] }>;

/**
 * Consulta pública: sem actor. "Ainda não começou" usa o relógio injetado. Com
 * `availability: 'all'` os já ocupados voltam com `available: false`, para a tela mostrar o
 * horário como indisponível sem saber quem reservou.
 */
export class ListAvailableSlotsUseCase {
  constructor(
    private readonly availability: SlotAvailabilityReader,
    private readonly dates: DateProvider,
  ) {}

  async execute(input: ListAvailableSlotsInput): Promise<ListAvailableSlotsOutput> {
    const items = await this.availability.listByDay({
      date: input.date,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      partySize: input.partySize,
      availability: input.availability ?? 'free',
      now: this.dates.now(),
    });
    return right({ items });
  }
}
