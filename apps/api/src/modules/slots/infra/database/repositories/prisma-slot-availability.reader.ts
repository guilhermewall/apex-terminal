import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { saoPauloDayRange } from '@/core/time/sao-paulo-day';
import { PrismaService } from '@/infra/database/prisma.service';
import { isUuid } from '@/infra/database/uuid';
import { OCCUPYING_STATUSES } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation-occupancy';
import {
  type FreeSlotsQuery,
  SlotAvailabilityReader,
} from '@/modules/slots/domain/slot/application/repositories/slot-availability.reader';
import { compareNamesPtBr } from '@/modules/slots/domain/slot/enterprise/services/compare-resources';
import { PrismaResourceMapper } from '../mappers/prisma-resource.mapper';
import { PrismaSlotMapper } from '../mappers/prisma-slot.mapper';

/** Read model público: só slot e recurso. Nenhuma coluna de reserva ou passageiro é selecionada. */
@Injectable()
export class PrismaSlotAvailabilityReader extends SlotAvailabilityReader {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async listFree(query: FreeSlotsQuery) {
    if (query.resourceId !== undefined && !isUuid(query.resourceId)) return [];
    const { start, end } = saoPauloDayRange(query.date);

    const resourceFilter: Prisma.ResourceWhereInput = {
      ...(query.resourceType ? { type: query.resourceType } : {}),
      ...(query.partySize !== undefined
        ? // capacity null (serviço) é mantido; capacity < partySize sai.
          { OR: [{ capacity: null }, { capacity: { gte: query.partySize } }] }
        : {}),
    };

    // Uma consulta só: slot + recurso (join). "Livre" = sem ocupante, não removido, ainda não iniciado.
    const rows = await this.prisma.client.slot.findMany({
      where: {
        deletedAt: null,
        // Dentro do dia civil e depois de `now`: o limite inferior mais restritivo vale.
        startsAt: { gte: start, lt: end, gt: query.now },
        ...(query.resourceId ? { resourceId: query.resourceId } : {}),
        resource: resourceFilter,
        reservations: { none: { status: { in: [...OCCUPYING_STATUSES] } } },
      },
      include: { resource: true },
    });

    // startsAt e depois nome do recurso em pt-BR (o mesmo comparador dos leitores em memória).
    return rows
      .sort(
        (a, b) =>
          a.startsAt.getTime() - b.startsAt.getTime() ||
          compareNamesPtBr(a.resource.name, b.resource.name),
      )
      .map(({ resource, ...slot }) => ({
        slot: PrismaSlotMapper.toDomain(slot),
        resource: PrismaResourceMapper.toDomain(resource),
      }));
  }
}
