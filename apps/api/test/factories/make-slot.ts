import { UniqueEntityId } from '../../src/core/entities/unique-entity-id';
import { Slot } from '../../src/modules/slots/domain/slot/enterprise/entities/slot';
import { TimeWindow } from '../../src/modules/slots/domain/slot/enterprise/entities/value-objects/time-window';

export type SlotProps = Parameters<typeof Slot.restore>[0];

export function makeWindow(startsAt: Date, endsAt: Date): TimeWindow {
  const result = TimeWindow.create(startsAt, endsAt);
  if (result.isLeft()) throw result.value;
  return result.value;
}

export function makeSlot(override: Partial<SlotProps> = {}, id?: UniqueEntityId): Slot {
  return Slot.restore(
    {
      resourceId: new UniqueEntityId(),
      window: makeWindow(new Date('2026-12-18T17:00:00Z'), new Date('2026-12-18T19:00:00Z')),
      createdBy: 'admin-1',
      deletedAt: null,
      createdAt: new Date('2026-12-17T12:00:00Z'),
      ...override,
    },
    id,
  );
}
