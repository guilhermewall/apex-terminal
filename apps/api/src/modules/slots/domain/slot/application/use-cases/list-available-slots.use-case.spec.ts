import { describe, expect, it } from 'vitest';
import { InMemorySlotAvailabilityReader } from '@test/in-memory/in-memory-slot-availability.reader';
import { makeReadSideWorld } from '@test/support/read-side-world';
import { ListAvailableSlotsUseCase } from './list-available-slots.use-case';

function setup() {
  const w = makeReadSideWorld();
  const reader = new InMemorySlotAvailabilityReader(w.slots, w.resources, w.reservations);
  const useCase = new ListAvailableSlotsUseCase(reader, w.dates);
  return { w, useCase };
}

async function ids(result: Awaited<ReturnType<ListAvailableSlotsUseCase['execute']>>) {
  return (result.value as { items: { slot: { id: { toString(): string } } }[] }).items.map((i) =>
    i.slot.id.toString(),
  );
}

describe('ListAvailableSlotsUseCase', () => {
  it('exclui slot com reserva confirmada e mantém slot só com pendentes', async () => {
    const { w, useCase } = setup();
    const r = w.addResource();
    const booked = w.addSlot(r.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    const pendingOnly = w.addSlot(r.id, '2026-12-18T15:00:00Z', '2026-12-18T16:00:00Z');
    const cancelledOnly = w.addSlot(r.id, '2026-12-18T17:00:00Z', '2026-12-18T18:00:00Z');
    w.addReservation(booked.id, { status: 'CONFIRMED' });
    w.addReservation(pendingOnly.id, { status: 'PENDING' });
    w.addReservation(cancelledOnly.id, { status: 'CANCELLED' });

    const result = await useCase.execute({ date: '2026-12-18' });

    expect(await ids(result)).toEqual([pendingOnly.id.toString(), cancelledOnly.id.toString()]);
  });

  it.each(['CHECKED_IN', 'COMPLETED'] as const)('exclui slot ocupado por %s', async (status) => {
    const { w, useCase } = setup();
    const r = w.addResource();
    const slot = w.addSlot(r.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    w.addReservation(slot.id, { status });

    expect(await ids(await useCase.execute({ date: '2026-12-18' }))).toEqual([]);
  });

  it('exclui recursos com capacidade menor que partySize e mantém os de capacidade nula', async () => {
    const { w, useCase } = setup();
    const small = w.addResource({
      slug: 'lounge',
      name: 'Lounge',
      type: 'VIP_LOUNGE',
      capacity: 4,
    });
    const big = w.addResource({ slug: 'gate', name: 'Portão', type: 'GATE', capacity: 10 });
    const hangar = w.addResource({
      slug: 'hangar',
      name: 'Hangar',
      type: 'HANGAR',
      capacity: null,
    });
    w.addSlot(small.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    const bigSlot = w.addSlot(big.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    const hangarSlot = w.addSlot(hangar.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');

    const result = await useCase.execute({ date: '2026-12-18', partySize: 6 });

    expect((await ids(result)).sort()).toEqual(
      [bigSlot.id.toString(), hangarSlot.id.toString()].sort(),
    );
  });

  it('exclui slots já iniciados e slots removidos', async () => {
    const { w, useCase } = setup();
    const r = w.addResource();
    w.addSlot(r.id, '2026-12-17T11:00:00Z', '2026-12-17T13:00:00Z'); // começou 11:00, agora 12:00
    w.addSlot(r.id, '2026-12-17T20:00:00Z', '2026-12-17T21:00:00Z', {
      deletedAt: new Date('2026-12-17T10:00:00Z'),
    });
    const future = w.addSlot(r.id, '2026-12-17T22:00:00Z', '2026-12-17T23:00:00Z');

    const result = await useCase.execute({ date: '2026-12-17' });

    expect(await ids(result)).toEqual([future.id.toString()]);
  });

  it('respeita a fronteira do dia em São Paulo', async () => {
    const { w, useCase } = setup();
    const r = w.addResource();
    const lateNight = w.addSlot(r.id, '2026-12-18T02:30:00Z', '2026-12-18T03:00:00Z'); // 23:30 dia 17 BRT
    w.addSlot(r.id, '2026-12-18T03:00:00Z', '2026-12-18T04:00:00Z'); // 00:00 dia 18 BRT

    const result = await useCase.execute({ date: '2026-12-17' });

    expect(await ids(result)).toEqual([lateNight.id.toString()]);
  });

  it('filtra por tipo e por recurso', async () => {
    const { w, useCase } = setup();
    const gate = w.addResource({ slug: 'gate', name: 'Portão', type: 'GATE' });
    const hangar = w.addResource({ slug: 'hangar', name: 'Hangar', type: 'HANGAR' });
    const gateSlot = w.addSlot(gate.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    const hangarSlot = w.addSlot(hangar.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');

    expect(await ids(await useCase.execute({ date: '2026-12-18', resourceType: 'GATE' }))).toEqual([
      gateSlot.id.toString(),
    ]);
    expect(
      await ids(await useCase.execute({ date: '2026-12-18', resourceId: hangar.id.toString() })),
    ).toEqual([hangarSlot.id.toString()]);
  });

  it('ordena por início e depois pelo nome do recurso', async () => {
    const { w, useCase } = setup();
    const zeta = w.addResource({ slug: 'zeta', name: 'Zeta', type: 'GATE' });
    const alfa = w.addResource({ slug: 'alfa', name: 'Alfa', type: 'HANGAR' });
    const zetaLate = w.addSlot(zeta.id, '2026-12-18T15:00:00Z', '2026-12-18T16:00:00Z');
    const zetaEarly = w.addSlot(zeta.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    const alfaEarly = w.addSlot(alfa.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');

    const result = await useCase.execute({ date: '2026-12-18' });

    expect(await ids(result)).toEqual([
      alfaEarly.id.toString(),
      zetaEarly.id.toString(),
      zetaLate.id.toString(),
    ]);
  });

  it('devolve o recurso junto de cada slot', async () => {
    const { w, useCase } = setup();
    const r = w.addResource({ slug: 'gate', name: 'Portão' });
    w.addSlot(r.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');

    const result = await useCase.execute({ date: '2026-12-18' });

    expect(result.value).toMatchObject({ items: [{ resource: { slug: 'gate' } }] });
  });

  describe('availability', () => {
    it('padrão "free": todos os itens vêm com available true', async () => {
      const { w, useCase } = setup();
      const r = w.addResource();
      const free = w.addSlot(r.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
      const taken = w.addSlot(r.id, '2026-12-18T15:00:00Z', '2026-12-18T16:00:00Z');
      w.addReservation(taken.id, { status: 'CONFIRMED' });

      const result = await useCase.execute({ date: '2026-12-18' });

      expect(result.value).toMatchObject({
        items: [{ slot: { id: free.id }, available: true }],
      });
    });

    it('"all" inclui os ocupados (available false) na ordem por início', async () => {
      const { w, useCase } = setup();
      const r = w.addResource();
      const taken = w.addSlot(r.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
      const free = w.addSlot(r.id, '2026-12-18T15:00:00Z', '2026-12-18T16:00:00Z');
      w.addReservation(taken.id, { status: 'CHECKED_IN' });

      const result = await useCase.execute({ date: '2026-12-18', availability: 'all' });

      const items = (
        result.value as { items: { slot: { id: { toString(): string } }; available: boolean }[] }
      ).items;
      expect(items.map((i) => [i.slot.id.toString(), i.available])).toEqual([
        [taken.id.toString(), false],
        [free.id.toString(), true],
      ]);
    });

    it('"all" continua excluindo removidos e já iniciados', async () => {
      const { w, useCase } = setup();
      const r = w.addResource();
      w.addSlot(r.id, '2026-12-17T11:00:00Z', '2026-12-17T13:00:00Z'); // começou (agora 12:00)
      w.addSlot(r.id, '2026-12-17T20:00:00Z', '2026-12-17T21:00:00Z', {
        deletedAt: new Date('2026-12-17T10:00:00Z'),
      });
      const future = w.addSlot(r.id, '2026-12-17T22:00:00Z', '2026-12-17T23:00:00Z');

      const result = await useCase.execute({ date: '2026-12-17', availability: 'all' });

      expect(await ids(result)).toEqual([future.id.toString()]);
    });

    it('"all" respeita os filtros de tipo e de capacidade', async () => {
      const { w, useCase } = setup();
      const small = w.addResource({
        slug: 'lounge',
        name: 'Lounge',
        type: 'VIP_LOUNGE',
        capacity: 2,
      });
      const big = w.addResource({ slug: 'gate', name: 'Portão', type: 'GATE', capacity: 10 });
      w.addSlot(small.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
      const bigSlot = w.addSlot(big.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
      w.addReservation(bigSlot.id, { status: 'CONFIRMED' });

      const result = await useCase.execute({
        date: '2026-12-18',
        availability: 'all',
        partySize: 5,
      });

      expect(await ids(result)).toEqual([bigSlot.id.toString()]);
    });
  });
});
