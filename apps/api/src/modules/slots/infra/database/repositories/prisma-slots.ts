import { Injectable } from '@nestjs/common';
import type { Slot as PrismaSlot } from '@prisma/client';
import { DomainEvents } from '@/core/events/domain-events';
import { isSlotOverlapViolation } from '@/infra/database/prisma-errors';
import { PrismaService } from '@/infra/database/prisma.service';
import { isUuid } from '@/infra/database/uuid';
import { SlotsRepository } from '@/modules/slots/domain/slot/application/repositories/slots.repository';
import { SlotOverlapError } from '@/modules/slots/domain/slot/application/use-cases/errors/slot-overlap.error';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import type { TimeWindow } from '@/modules/slots/domain/slot/enterprise/entities/value-objects/time-window';
import { PrismaSlotMapper } from '../mappers/prisma-slot.mapper';

const LOCK_TIMEOUT = '5s';
/** Mensagem ao usuário: nunca a do banco. O use case monta uma mais específica quando pega antes. */
const OVERLAP_MESSAGE = 'Já existe um slot neste recurso que sobrepõe este horário.';

@Injectable()
export class PrismaSlotsRepository extends SlotsRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly domainEvents: DomainEvents,
  ) {
    super();
  }

  async findById(id: string): Promise<Slot | null> {
    if (!isUuid(id)) return null;
    const raw = await this.prisma.client.slot.findUnique({ where: { id } });
    return raw ? PrismaSlotMapper.toDomain(raw) : null;
  }

  /**
   * Trava e lê numa só instrução (`FOR UPDATE` devolve a versão já confirmada, mesmo depois de
   * esperar). `lock_timeout` curto faz um detentor travado falhar rápido em vez de consumir o
   * timeout inteiro da transação; vale até o fim dela (SET LOCAL).
   */
  async findByIdForUpdate(id: string): Promise<Slot | null> {
    if (!this.prisma.activeTransaction()) {
      throw new Error('findByIdForUpdate só pode ser chamado dentro de TransactionManager.run.');
    }
    if (!isUuid(id)) return null;
    const client = this.prisma.client;
    await client.$executeRawUnsafe(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT}'`);
    const rows = await client.$queryRaw<PrismaSlot[]>`
      SELECT * FROM "Slot" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return rows[0] ? PrismaSlotMapper.toDomain(rows[0]) : null;
  }

  async lockResource(resourceId: string): Promise<void> {
    if (!this.prisma.activeTransaction()) {
      throw new Error('lockResource só pode ser chamado dentro de TransactionManager.run.');
    }
    if (!isUuid(resourceId)) return;
    const client = this.prisma.client;
    await client.$executeRawUnsafe(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT}'`);
    // NO KEY UPDATE não conflita com o FOR KEY SHARE que a FK de Slot toma no Resource: só serializa
    // quem também trava o Resource (outra criação de slot). Ordem global: resource → slot → reservas.
    await client.$queryRaw`SELECT 1 FROM "Resource" WHERE "id" = ${resourceId}::uuid FOR NO KEY UPDATE`;
  }

  async findOverlapping(resourceId: string, window: TimeWindow): Promise<Slot | null> {
    if (!isUuid(resourceId)) return null;
    // Semiaberto [start, end): tocar na borda não sobrepõe.
    const raw = await this.prisma.client.slot.findFirst({
      where: {
        resourceId,
        deletedAt: null,
        startsAt: { lt: window.endsAt },
        endsAt: { gt: window.startsAt },
      },
      orderBy: { startsAt: 'asc' },
    });
    return raw ? PrismaSlotMapper.toDomain(raw) : null;
  }

  async create(slot: Slot): Promise<void> {
    await this.translateOverlap(() =>
      this.prisma.client.slot.create({ data: PrismaSlotMapper.toPrisma(slot) }),
    );
    await this.domainEvents.dispatch(slot, 'pre-commit');
  }

  async save(slot: Slot): Promise<void> {
    // Só a remoção lógica muda num slot existente; janela e dono nunca são reescritos.
    await this.translateOverlap(() =>
      this.prisma.client.slot.update({
        where: { id: slot.id.toString() },
        data: { deletedAt: slot.deletedAt },
      }),
    );
    await this.domainEvents.dispatch(slot, 'pre-commit');
  }

  /** R10: a exclusion constraint vira SlotOverlapError lançado; nunca um left aqui dentro. */
  private async translateOverlap(write: () => Promise<PrismaSlot>): Promise<void> {
    try {
      await write();
    } catch (error) {
      if (isSlotOverlapViolation(error)) throw new SlotOverlapError(OVERLAP_MESSAGE);
      throw error;
    }
  }
}
