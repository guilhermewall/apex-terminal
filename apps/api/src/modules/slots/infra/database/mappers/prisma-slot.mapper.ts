import type { Prisma, Slot as PrismaSlot } from '@prisma/client';
import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import { TimeWindow } from '@/modules/slots/domain/slot/enterprise/entities/value-objects/time-window';

export class PrismaSlotMapper {
  static toDomain(raw: PrismaSlot): Slot {
    return Slot.restore(
      {
        resourceId: new UniqueEntityId(raw.resourceId),
        window: TimeWindow.restore(raw.startsAt, raw.endsAt),
        createdBy: raw.createdById,
        deletedAt: raw.deletedAt ? new Date(raw.deletedAt) : null,
        createdAt: new Date(raw.createdAt),
      },
      new UniqueEntityId(raw.id),
    );
  }

  static toPrisma(slot: Slot): Prisma.SlotUncheckedCreateInput {
    return {
      id: slot.id.toString(),
      resourceId: slot.resourceId.toString(),
      startsAt: slot.window.startsAt,
      endsAt: slot.window.endsAt,
      createdById: slot.createdBy,
      deletedAt: slot.deletedAt,
      createdAt: slot.createdAt,
    };
  }
}
