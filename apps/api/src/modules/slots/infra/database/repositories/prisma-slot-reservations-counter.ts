import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/infra/database/prisma.service';
import { isUuid } from '@/infra/database/uuid';
import { SlotReservationsCounter } from '@/modules/slots/domain/slot/application/repositories/slot-reservations-counter';

@Injectable()
export class PrismaSlotReservationsCounter extends SlotReservationsCounter {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async countNonCancelled(slotId: string): Promise<number> {
    if (!isUuid(slotId)) return 0;
    return this.prisma.client.reservation.count({
      where: { slotId, status: { not: 'CANCELLED' } },
    });
  }
}
