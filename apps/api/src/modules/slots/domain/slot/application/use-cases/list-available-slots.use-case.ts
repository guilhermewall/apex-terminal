import type { ResourceType } from '@apex/contracts';
import { type Either, right } from '@/core/either';
import type { DateProvider } from '@/core/ports/date-provider';
import type { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import type { SlotAvailabilityReader } from '../repositories/slot-availability.reader';

export interface ListAvailableSlotsInput {
  date: string;
  resourceType?: ResourceType;
  resourceId?: string;
  partySize?: number;
}

export type ListAvailableSlotsOutput = Either<
  never,
  { items: { slot: Slot; resource: Resource }[] }
>;

/** Consulta pública: sem actor. "Ainda não começou" usa o relógio injetado. */
export class ListAvailableSlotsUseCase {
  constructor(
    private readonly availability: SlotAvailabilityReader,
    private readonly dates: DateProvider,
  ) {}

  async execute(input: ListAvailableSlotsInput): Promise<ListAvailableSlotsOutput> {
    const items = await this.availability.listFree({
      date: input.date,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      partySize: input.partySize,
      now: this.dates.now(),
    });
    return right({ items });
  }
}
