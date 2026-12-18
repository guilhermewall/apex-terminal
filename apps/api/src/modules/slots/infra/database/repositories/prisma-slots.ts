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

  /**
   * Dentro de uma transação, trava a linha do slot (`FOR UPDATE`) antes de ler. É o que torna
   * seguros, contra reservas concorrentes, o "tem reserva ativa?" + remoção lógica do RemoveSlot
   * e a checagem "slot removido?" do CreateReservation: quem chega depois espera o commit de quem
   * chegou antes e então lê o estado já confirmado. Fora de transação é uma leitura simples.
   */
  async findById(id: string): Promise<Slot | null> {
    if (!isUuid(id)) return null;
    if (this.prisma.activeTransaction()) {
      await this.prisma.client.$queryRaw`SELECT id FROM "Slot" WHERE id = ${id}::uuid FOR UPDATE`;
    }
    const raw = await this.prisma.client.slot.findUnique({ where: { id } });
    return raw ? PrismaSlotMapper.toDomain(raw) : null;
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
    const { id, ...data } = PrismaSlotMapper.toPrisma(slot);
    await this.translateOverlap(() =>
      this.prisma.client.slot.upsert({ where: { id }, create: { id, ...data }, update: data }),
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
