import { Injectable } from '@nestjs/common';
import type { ActorKind, ReservationStatus } from '@prisma/client';
import { PrismaService } from '@/infra/database/prisma.service';
import { isUuid } from '@/infra/database/uuid';
import {
  type HistoryEntry,
  type NewHistoryEntry,
  ReservationHistoryRepository,
} from '@/modules/reservations/domain/reservation/application/repositories/reservation-history.repository';

interface HistoryRow {
  id: string;
  fromStatus: ReservationStatus | null;
  toStatus: ReservationStatus;
  actorId: string | null;
  actorKind: ActorKind;
  reason: string | null;
  occurredAt: Date;
  actorName: string | null;
}

@Injectable()
export class PrismaReservationHistoryRepository extends ReservationHistoryRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async append(entry: NewHistoryEntry): Promise<void> {
    await this.prisma.client.reservationStatusChange.create({
      data: {
        reservationId: entry.reservationId,
        fromStatus: entry.fromStatus,
        toStatus: entry.toStatus,
        actorId: entry.actorId,
        actorKind: entry.actorKind,
        reason: entry.reason,
        occurredAt: entry.occurredAt,
      },
    });
  }

  /**
   * Uma consulta com LEFT JOIN em User (o ator é nulo nas entradas do sistema). Cronológica:
   * `occurredAt` asc e, nos empates, `id` para a ordem ser estável entre chamadas.
   */
  async listByReservation(reservationId: string): Promise<HistoryEntry[]> {
    if (!isUuid(reservationId)) return [];
    const rows = await this.prisma.client.$queryRaw<HistoryRow[]>`
      SELECT h."id", h."fromStatus", h."toStatus", h."actorId", h."actorKind", h."reason",
             h."occurredAt", u."name" AS "actorName"
      FROM "ReservationStatusChange" h
      LEFT JOIN "User" u ON u."id" = h."actorId"
      WHERE h."reservationId" = ${reservationId}::uuid
      ORDER BY h."occurredAt" ASC, h."id" ASC`;

    return rows.map((row) => ({
      id: row.id,
      fromStatus: row.fromStatus,
      toStatus: row.toStatus,
      actor: row.actorId ? { id: row.actorId, name: row.actorName ?? '' } : null,
      actorKind: row.actorKind,
      reason: row.reason,
      occurredAt: new Date(row.occurredAt),
    }));
  }
}
