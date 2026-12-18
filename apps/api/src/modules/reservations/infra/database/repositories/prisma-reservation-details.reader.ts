import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { saoPauloDayRange } from '@/core/time/sao-paulo-day';
import { PrismaService } from '@/infra/database/prisma.service';
import { isUuid } from '@/infra/database/uuid';
import {
  type ListReservationsQuery,
  type ReservationDetails,
  ReservationDetailsReader,
} from '@/modules/reservations/domain/reservation/application/repositories/reservation-details.reader';
import { PrismaResourceMapper } from '@/modules/slots/infra/database/mappers/prisma-resource.mapper';
import { PrismaSlotMapper } from '@/modules/slots/infra/database/mappers/prisma-slot.mapper';
import { PrismaReservationMapper } from '../mappers/prisma-reservation.mapper';

const INCLUDE = {
  slot: { include: { resource: true } },
} satisfies Prisma.ReservationInclude;

/** Criador sem linha em User (a coluna não tem FK): o leitor Prisma nunca falha por isso. */
const REMOVED_USER_NAME = 'Usuário removido';

type Row = Prisma.ReservationGetPayload<{ include: typeof INCLUDE }>;

@Injectable()
export class PrismaReservationDetailsReader extends ReservationDetailsReader {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findById(id: string): Promise<ReservationDetails | null> {
    if (!isUuid(id)) return null;
    const row = await this.prisma.client.reservation.findUnique({
      where: { id },
      include: INCLUDE,
    });
    if (!row) return null;
    const names = await this.userNames([row.createdById]);
    return this.toDetails(row, names);
  }

  async list(query: ListReservationsQuery) {
    if (query.slotId !== undefined && !isUuid(query.slotId)) return { items: [], total: 0 };

    const range = query.date ? saoPauloDayRange(query.date) : null;
    const where: Prisma.ReservationWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.slotId ? { slotId: query.slotId } : {}),
      ...(range ? { slot: { startsAt: { gte: range.start, lt: range.end } } } : {}),
    };

    // Página e total em paralelo; slot/recurso vêm por join e os nomes de quem criou numa consulta
    // única para a página inteira (sem N+1).
    const [rows, total] = await Promise.all([
      this.prisma.client.reservation.findMany({
        where,
        include: INCLUDE,
        orderBy: [{ slot: { startsAt: 'asc' } }, { createdAt: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.client.reservation.count({ where }),
    ]);
    const names = await this.userNames(rows.map((r) => r.createdById));
    return { items: rows.map((row) => this.toDetails(row, names)), total };
  }

  private async userNames(ids: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const users = await this.prisma.client.user.findMany({
      where: { id: { in: unique } },
      select: { id: true, name: true },
    });
    return new Map(users.map((u) => [u.id, u.name]));
  }

  private toDetails(row: Row, names: Map<string, string>): ReservationDetails {
    const { slot: slotWithResource, ...reservation } = row;
    const { resource, ...slot } = slotWithResource;
    return {
      reservation: PrismaReservationMapper.toDomain(reservation),
      slot: PrismaSlotMapper.toDomain(slot),
      resource: PrismaResourceMapper.toDomain(resource),
      createdBy: { id: row.createdById, name: names.get(row.createdById) ?? REMOVED_USER_NAME },
    };
  }
}
