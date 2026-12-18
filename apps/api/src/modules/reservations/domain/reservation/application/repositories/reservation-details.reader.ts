import type { ReservationStatus } from '@apex/contracts';
import type { Reservation } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation';
import type { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';

/** Read model: a reserva com o que a tela precisa (slot, recurso e nome de quem criou). */
export type ReservationDetails = {
  reservation: Reservation;
  slot: Slot;
  resource: Resource;
  createdBy: { id: string; name: string };
};

export interface ListReservationsQuery {
  status?: ReservationStatus;
  /** Dia civil YYYY-MM-DD em America/Sao_Paulo, aplicado sobre `slot.startsAt`. */
  date?: string;
  slotId?: string;
  /** Base 1. */
  page: number;
  pageSize: number;
}

/**
 * Criador sem usuário correspondente: o leitor Prisma devolve o nome 'Usuário removido' (a coluna
 * não tem FK, então pode acontecer). Os fakes em memória lançam de propósito: em teste isso é uma
 * fixture incompleta, não um dado legítimo. A divergência é intencional.
 */
export abstract class ReservationDetailsReader {
  abstract findById(id: string): Promise<ReservationDetails | null>;
  /** Ordena por `slot.startsAt` asc e depois `createdAt` asc. `total` conta todos os resultados. */
  abstract list(
    query: ListReservationsQuery,
  ): Promise<{ items: ReservationDetails[]; total: number }>;
}
