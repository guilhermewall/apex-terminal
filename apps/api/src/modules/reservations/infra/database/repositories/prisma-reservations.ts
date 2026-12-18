import { Injectable } from '@nestjs/common';
import { DomainEvents } from '@/core/events/domain-events';
import { isOccupantViolation } from '@/infra/database/prisma-errors';
import { PrismaService } from '@/infra/database/prisma.service';
import { isUuid } from '@/infra/database/uuid';
import { ReservationsRepository } from '@/modules/reservations/domain/reservation/application/repositories/reservations.repository';
import { SlotAlreadyBookedError } from '@/modules/reservations/domain/reservation/application/use-cases/errors/slot-already-booked.error';
import type { Reservation } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation';
import { OCCUPYING_STATUSES } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation-occupancy';
import { PrismaReservationMapper } from '../mappers/prisma-reservation.mapper';

@Injectable()
export class PrismaReservationsRepository extends ReservationsRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly domainEvents: DomainEvents,
  ) {
    super();
  }

  async findById(id: string): Promise<Reservation | null> {
    if (!isUuid(id)) return null;
    const raw = await this.prisma.client.reservation.findUnique({ where: { id } });
    return raw ? PrismaReservationMapper.toDomain(raw) : null;
  }

  async findPendingBySlot(slotId: string): Promise<Reservation[]> {
    if (!isUuid(slotId)) return [];
    const rows = await this.prisma.client.reservation.findMany({
      where: { slotId, status: 'PENDING' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(PrismaReservationMapper.toDomain);
  }

  async hasOccupying(slotId: string, excludeId?: string): Promise<boolean> {
    if (!isUuid(slotId)) return false;
    const found = await this.prisma.client.reservation.findFirst({
      where: {
        slotId,
        status: { in: [...OCCUPYING_STATUSES] },
        ...(excludeId && isUuid(excludeId) ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    return found !== null;
  }

  async existsByCode(code: string): Promise<boolean> {
    return (await this.prisma.client.reservation.count({ where: { code } })) > 0;
  }

  async create(reservation: Reservation): Promise<void> {
    await this.writeOccupancyAware(() =>
      this.prisma.client.reservation.create({
        data: PrismaReservationMapper.toPrisma(reservation),
      }),
    );
    await this.domainEvents.dispatch(reservation, 'pre-commit');
  }

  async save(reservation: Reservation): Promise<void> {
    const { id, ...data } = PrismaReservationMapper.toPrisma(reservation);
    await this.writeOccupancyAware(() =>
      this.prisma.client.reservation.upsert({
        where: { id },
        create: { id, ...data },
        update: data,
      }),
    );
    await this.domainEvents.dispatch(reservation, 'pre-commit');
  }

  /**
   * R1: o índice único parcial venceu a corrida. O erro propaga como throw tipado (a transação do
   * Postgres já está abortada, então nunca viramos left aqui dentro); outros P2002, como o do
   * `code`, seguem como vieram.
   */
  private async writeOccupancyAware(write: () => Promise<unknown>): Promise<void> {
    try {
      await write();
    } catch (error) {
      if (isOccupantViolation(error)) throw new SlotAlreadyBookedError();
      throw error;
    }
  }
}
