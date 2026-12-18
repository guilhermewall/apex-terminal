import { beforeEach, describe, expect, it } from 'vitest';
import { DomainEvents } from '@/core/events/domain-events';
import type { Actor } from '@/core/types/actor';
import { makeSlot, makeWindow } from '@test/factories/make-slot';
import { FakeDateProvider } from '@test/fakes/fake-date-provider';
import { InMemorySlotReservationsCounter } from '@test/in-memory/in-memory-slot-reservations-counter';
import { InMemorySlotsRepository } from '@test/in-memory/in-memory-slots.repository';
import { InMemoryTransactionManager } from '@test/in-memory/in-memory-transaction-manager';
import { RemoveSlotUseCase } from './remove-slot.use-case';

const admin: Actor = { userId: 'admin-1', role: 'ADMIN' };
const agent: Actor = { userId: 'agent-1', role: 'AGENT' };

describe('RemoveSlotUseCase', () => {
  let slots: InMemorySlotsRepository;
  let counter: InMemorySlotReservationsCounter;
  let domainEvents: DomainEvents;
  let dates: FakeDateProvider;
  let sut: RemoveSlotUseCase;

  beforeEach(() => {
    domainEvents = new DomainEvents();
    slots = new InMemorySlotsRepository(domainEvents);
    counter = new InMemorySlotReservationsCounter();
    dates = new FakeDateProvider();
    sut = new RemoveSlotUseCase(
      slots,
      counter,
      new InMemoryTransactionManager(),
      domainEvents,
      dates,
    );
  });

  it('AGENT recebe ForbiddenActionError', async () => {
    const slot = makeSlot();
    slots.items.push(slot);

    const result = await sut.execute({ actor: agent, slotId: slot.id.toString() });

    expect(result.value).toMatchObject({ code: 'FORBIDDEN_ACTION' });
    expect((await slots.findById(slot.id.toString()))!.isRemoved).toBe(false);
  });

  it('autorização vem antes de tudo: AGENT com slot inexistente recebe FORBIDDEN_ACTION', async () => {
    const result = await sut.execute({ actor: agent, slotId: 'nao-existe' });

    expect(result.value).toMatchObject({ code: 'FORBIDDEN_ACTION' });
  });

  it('recusa slot inexistente ou já removido', async () => {
    const removed = makeSlot({ deletedAt: new Date('2026-12-17T10:00:00Z') });
    slots.items.push(removed);

    expect((await sut.execute({ actor: admin, slotId: 'x' })).value).toMatchObject({
      code: 'SLOT_NOT_FOUND',
    });
    expect(
      (await sut.execute({ actor: admin, slotId: removed.id.toString() })).value,
    ).toMatchObject({ code: 'SLOT_NOT_FOUND' });
  });

  it('recusa quando há reserva não cancelada', async () => {
    const slot = makeSlot();
    slots.items.push(slot);
    counter.set(slot.id.toString(), 1);

    const result = await sut.execute({ actor: admin, slotId: slot.id.toString() });

    expect(result.isLeft()).toBe(true);
    expect(result.value).toMatchObject({
      code: 'SLOT_HAS_RESERVATIONS',
      message: 'Este slot tem reservas ativas e não pode ser removido.',
    });
    expect((await slots.findById(slot.id.toString()))!.isRemoved).toBe(false);
  });

  it('remove logicamente slot sem reservas e some de findOverlapping', async () => {
    const window = makeWindow(new Date('2026-12-18T17:00:00Z'), new Date('2026-12-18T19:00:00Z'));
    const slot = makeSlot({ window });
    slots.items.push(slot);
    const seen: string[] = [];
    domainEvents.register(
      'slot.removed',
      { handle: async () => void seen.push('pre') },
      'pre-commit',
    );
    domainEvents.register(
      'slot.removed',
      { handle: async () => void seen.push('post') },
      'post-commit',
    );

    const result = await sut.execute({ actor: admin, slotId: slot.id.toString() });

    expect(result.isRight()).toBe(true);
    expect((await slots.findById(slot.id.toString()))!.isRemoved).toBe(true);
    expect((await slots.findById(slot.id.toString()))!.deletedAt).toEqual(dates.now());
    expect(await slots.findOverlapping(slot.resourceId.toString(), window)).toBeNull();
    expect(seen).toEqual(['pre', 'post']);
  });

  it('remover duas vezes não gera segundo evento', () => {
    const slot = makeSlot();
    slot.remove(new Date('2026-12-17T12:00:00Z'));
    slot.remove(new Date('2026-12-17T13:00:00Z'));

    expect(slot.domainEvents.filter((e) => e.name === 'slot.removed')).toHaveLength(1);
    expect(slot.deletedAt).toEqual(new Date('2026-12-17T12:00:00Z'));
  });
});
