import type { ReservationHistoryResponse } from '@apex/contracts';
import type { HistoryEntry } from '@/modules/reservations/domain/reservation/application/repositories/reservation-history.repository';

export class ReservationHistoryPresenter {
  /** Só a linha do tempo: nenhum dado do passageiro. O ator é `null` nas ações do sistema. */
  static toHttp(entries: HistoryEntry[]): ReservationHistoryResponse {
    return {
      items: entries.map((entry) => ({
        id: entry.id,
        fromStatus: entry.fromStatus,
        toStatus: entry.toStatus,
        actor: entry.actor ? { id: entry.actor.id, name: entry.actor.name } : null,
        actorKind: entry.actorKind,
        reason: entry.reason,
        occurredAt: entry.occurredAt.toISOString(),
      })),
    };
  }
}
