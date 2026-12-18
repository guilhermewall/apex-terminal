import type { ResourceType } from '@apex/contracts';
import type { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';

export interface FreeSlotsQuery {
  /** Dia civil YYYY-MM-DD em America/Sao_Paulo. */
  date: string;
  resourceType?: ResourceType;
  resourceId?: string;
  /** Exclui recursos com capacidade menor; recursos sem capacidade (null) são mantidos. */
  partySize?: number;
  now: Date;
}

/**
 * Read model de disponibilidade. Livre = não removido, sem ocupante
 * (CONFIRMED, CHECKED_IN, COMPLETED) e com `startsAt > now`.
 * Ordenado por `startsAt` asc e depois pelo nome do recurso.
 */
export abstract class SlotAvailabilityReader {
  abstract listFree(query: FreeSlotsQuery): Promise<{ slot: Slot; resource: Resource }[]>;
}
