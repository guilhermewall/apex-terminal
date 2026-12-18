import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import {
  type HistoryEntry,
  type NewHistoryEntry,
  ReservationHistoryRepository,
} from '@/modules/reservations/domain/reservation/application/repositories/reservation-history.repository';

type StoredEntry = Omit<HistoryEntry, 'actor'> & { reservationId: string; actorId: string | null };

export class InMemoryReservationHistoryRepository extends ReservationHistoryRepository {
  items: StoredEntry[] = [];

  /** `userNames` faz o papel do JOIN com users que o repositório Prisma fará. */
  constructor(private readonly userNames: ReadonlyMap<string, string>) {
    super();
  }

  async append(entry: NewHistoryEntry): Promise<void> {
    this.items.push({
      ...entry,
      id: new UniqueEntityId().toString(),
      occurredAt: new Date(entry.occurredAt),
    });
  }

  async listByReservation(reservationId: string): Promise<HistoryEntry[]> {
    return this.items
      .filter((e) => e.reservationId === reservationId)
      .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime())
      .map(({ reservationId: _reservationId, actorId, ...entry }) => ({
        ...entry,
        occurredAt: new Date(entry.occurredAt),
        actor: actorId ? { id: actorId, name: this.nameOf(actorId) } : null,
      }));
  }

  private nameOf(userId: string): string {
    const name = this.userNames.get(userId);
    if (name === undefined) throw new Error(`Fixture sem usuário cadastrado: ${userId}`);
    return name;
  }
}
