import { describe, expect, it } from 'vitest';
import { InMemorySlotAvailabilityReader } from '@test/in-memory/in-memory-slot-availability.reader';
import { makeReadSideWorld } from '@test/support/read-side-world';
import { SlotNotFoundError } from './errors/slot-not-found.error';
import { GetPublicSlotUseCase } from './get-public-slot.use-case';

function setup() {
  const w = makeReadSideWorld(); // agora: 2026-12-17T12:00:00Z
  const reader = new InMemorySlotAvailabilityReader(w.slots, w.resources, w.reservations);
  return { w, useCase: new GetPublicSlotUseCase(reader, w.dates) };
}

describe('GetPublicSlotUseCase', () => {
  it('devolve slot e recurso, disponível quando livre e ainda não iniciado', async () => {
    const { w, useCase } = setup();
    const r = w.addResource({ slug: 'gate', name: 'Portão' });
    const slot = w.addSlot(r.id, '2026-12-17T22:00:00Z', '2026-12-17T23:00:00Z');

    const result = await useCase.execute({ slotId: slot.id.toString() });

    expect(result.isRight()).toBe(true);
    expect(result.value).toMatchObject({
      slot: { id: slot.id },
      resource: { slug: 'gate' },
      available: true,
    });
  });

  it('com ocupante (confirmada, check-in ou concluída): available false', async () => {
    const { w, useCase } = setup();
    const r = w.addResource();
    const slot = w.addSlot(r.id, '2026-12-17T22:00:00Z', '2026-12-17T23:00:00Z');
    w.addReservation(slot.id, { status: 'CONFIRMED' });

    const result = await useCase.execute({ slotId: slot.id.toString() });

    expect(result.value).toMatchObject({ available: false });
  });

  it('só com pendentes ou canceladas continua disponível (R1)', async () => {
    const { w, useCase } = setup();
    const r = w.addResource();
    const slot = w.addSlot(r.id, '2026-12-17T22:00:00Z', '2026-12-17T23:00:00Z');
    w.addReservation(slot.id, { status: 'PENDING' });
    w.addReservation(slot.id, { status: 'CANCELLED' });

    const result = await useCase.execute({ slotId: slot.id.toString() });

    expect(result.value).toMatchObject({ available: true });
  });

  it('slot que já começou é devolvido com available false', async () => {
    const { w, useCase } = setup();
    const r = w.addResource();
    const slot = w.addSlot(r.id, '2026-12-17T11:00:00Z', '2026-12-17T13:00:00Z');

    const result = await useCase.execute({ slotId: slot.id.toString() });

    expect(result.isRight()).toBe(true);
    expect(result.value).toMatchObject({ available: false });
  });

  it('slot removido ou inexistente: SlotNotFoundError', async () => {
    const { w, useCase } = setup();
    const r = w.addResource();
    const removed = w.addSlot(r.id, '2026-12-17T22:00:00Z', '2026-12-17T23:00:00Z', {
      deletedAt: new Date('2026-12-17T10:00:00Z'),
    });

    for (const slotId of [removed.id.toString(), 'nao-existe']) {
      const result = await useCase.execute({ slotId });
      expect(result.isLeft()).toBe(true);
      expect(result.value).toBeInstanceOf(SlotNotFoundError);
    }
  });
});
