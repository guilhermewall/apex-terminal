import { Injectable } from '@nestjs/common';
import { saoPauloDayRange } from '@/core/time/sao-paulo-day';
import { PrismaService } from '@/infra/database/prisma.service';
import {
  REMOVED_USER_NAME,
  type SlotBoardRawRow,
  SlotBoardReader,
} from '@/modules/slots/domain/slot/application/repositories/slot-board.reader';
import { compareResources } from '@/modules/slots/domain/slot/enterprise/services/compare-resources';
import { PrismaResourceMapper } from '../mappers/prisma-resource.mapper';
import { PrismaSlotMapper } from '../mappers/prisma-slot.mapper';

/** Só junta dados crus; a precedência de status é `resolveSlotBoardStatus`, aplicada pelo use case. */
@Injectable()
export class PrismaSlotBoardReader extends SlotBoardReader {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async board(date: string): Promise<SlotBoardRawRow[]> {
    const { start, end } = saoPauloDayRange(date);

    // Uma consulta: recursos com seus slots do dia (sem removidos) e, de cada slot, só id e status
    // das reservas, com `cancelledAt` para achar a cancelada mais recente (nada de passageiro).
    const resources = await this.prisma.client.resource.findMany({
      include: {
        slots: {
          where: { deletedAt: null, startsAt: { gte: start, lt: end } },
          orderBy: { startsAt: 'asc' },
          include: {
            reservations: {
              select: { id: true, status: true, cancelledAt: true },
              orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            },
          },
        },
      },
    });

    // Segunda consulta: só id e nome dos criadores (modelo de leitura; sem importar o módulo identity).
    const creatorIds = [...new Set(resources.flatMap((r) => r.slots.map((s) => s.createdById)))];
    const creators = creatorIds.length
      ? await this.prisma.client.user.findMany({
          where: { id: { in: creatorIds } },
          select: { id: true, name: true },
        })
      : [];
    const nameById = new Map(creators.map((u) => [u.id, u.name]));

    return resources
      .map(({ slots, ...resource }) => ({
        resource: PrismaResourceMapper.toDomain(resource),
        slots: slots.map(({ reservations, ...slot }) => ({
          slot: PrismaSlotMapper.toDomain(slot),
          reservations,
          createdByName: nameById.get(slot.createdById) ?? REMOVED_USER_NAME,
        })),
      }))
      .sort((a, b) => compareResources(a.resource, b.resource));
  }
}
