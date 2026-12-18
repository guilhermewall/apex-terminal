import type { ResourceType } from '@apex/contracts';
import type { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';

export interface ListSlotsByDayQuery {
  /** Dia civil YYYY-MM-DD em America/Sao_Paulo. */
  date: string;
  resourceType?: ResourceType;
  resourceId?: string;
  /** Exclui recursos com capacidade menor; recursos sem capacidade (null) são mantidos. */
  partySize?: number;
  /** `free`: só os livres. `all`: também os já ocupados (com `available: false`). */
  availability: 'free' | 'all';
  now: Date;
}

/** Slot com seu recurso e o único dado derivado de reservas que é público: o booleano. */
export interface SlotWithAvailability {
  slot: Slot;
  resource: Resource;
  available: boolean;
}

/**
 * Read model público de disponibilidade. Livre = não removido, `startsAt > now` e sem ocupante
 * (OCCUPYING_STATUSES). Nunca expõe reserva ou passageiro, só `available`.
 */
export abstract class SlotAvailabilityReader {
  /**
   * Slots ainda não iniciados e não removidos do dia. Com `availability: 'free'` só os livres.
   * Ordenado por `startsAt` asc e depois pelo nome do recurso.
   */
  abstract listByDay(query: ListSlotsByDayQuery): Promise<SlotWithAvailability[]>;
  /**
   * Um slot pelo id, ou null se não existe, é removido ou o id é malformado. Diferente da
   * listagem, devolve também o que já começou (com `available: false`).
   */
  abstract findById(id: string, now: Date): Promise<SlotWithAvailability | null>;
}
