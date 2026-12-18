import { OCCUPYING_STATUSES } from '@apex/contracts';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { saoPauloDayRange } from '@/core/time/sao-paulo-day';
import { PrismaService } from '@/infra/database/prisma.service';
import { isUuid } from '@/infra/database/uuid';
import {
  type ListSlotsByDayQuery,
  SlotAvailabilityReader,
  type SlotWithAvailability,
} from '@/modules/slots/domain/slot/application/repositories/slot-availability.reader';
import { compareNamesPtBr } from '@/modules/slots/domain/slot/enterprise/services/compare-resources';
import { PrismaResourceMapper } from '../mappers/prisma-resource.mapper';
import { PrismaSlotMapper } from '../mappers/prisma-slot.mapper';

/** Prisma `Slot` com recurso e a contagem de ocupantes (só um número, nunca as linhas). */
const withOccupantCount = {
  resource: true,
  _count: {
    select: { reservations: { where: { status: { in: [...OCCUPYING_STATUSES] } } } },
  },
} satisfies Prisma.SlotInclude;

/**
 * Read model público: só slot, recurso e `available`. Nenhuma coluna de reserva ou passageiro é
 * selecionada; os ocupantes entram apenas como uma contagem (`_count`).
 */
@Injectable()
export class PrismaSlotAvailabilityReader extends SlotAvailabilityReader {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async listByDay(query: ListSlotsByDayQuery): Promise<SlotWithAvailability[]> {
    if (query.resourceId !== undefined && !isUuid(query.resourceId)) return [];
    const { start, end } = saoPauloDayRange(query.date);

    const resourceFilter: Prisma.ResourceWhereInput = {
      ...(query.resourceType ? { type: query.resourceType } : {}),
      ...(query.partySize !== undefined
        ? // capacity null (serviço) é mantido; capacity < partySize sai.
          { OR: [{ capacity: null }, { capacity: { gte: query.partySize } }] }
        : {}),
    };

    // Uma consulta só: slot + recurso (join) + contagem de ocupantes.
    const rows = await this.prisma.client.slot.findMany({
      where: {
        deletedAt: null,
        // Dentro do dia civil e depois de `now`: o limite inferior mais restritivo vale.
        startsAt: { gte: start, lt: end, gt: query.now },
        ...(query.resourceId ? { resourceId: query.resourceId } : {}),
        resource: resourceFilter,
        ...(query.availability === 'free'
          ? { reservations: { none: { status: { in: [...OCCUPYING_STATUSES] } } } }
          : {}),
      },
      include: withOccupantCount,
    });

    // startsAt e depois nome do recurso em pt-BR (o mesmo comparador dos leitores em memória).
    return rows
      .sort(
        (a, b) =>
          a.startsAt.getTime() - b.startsAt.getTime() ||
          compareNamesPtBr(a.resource.name, b.resource.name),
      )
      .map(({ resource, _count, ...slot }) => ({
        slot: PrismaSlotMapper.toDomain(slot),
        resource: PrismaResourceMapper.toDomain(resource),
        available: _count.reservations === 0,
      }));
  }

  async findById(id: string, now: Date): Promise<SlotWithAvailability | null> {
    if (!isUuid(id)) return null;
    const row = await this.prisma.client.slot.findFirst({
      where: { id, deletedAt: null },
      include: withOccupantCount,
    });
    if (!row) return null;
    const { resource, _count, ...slot } = row;
    return {
      slot: PrismaSlotMapper.toDomain(slot),
      resource: PrismaResourceMapper.toDomain(resource),
      available: row.startsAt > now && _count.reservations === 0,
    };
  }
}
