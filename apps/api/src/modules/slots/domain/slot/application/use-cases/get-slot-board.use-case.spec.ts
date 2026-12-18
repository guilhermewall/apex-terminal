import { describe, expect, it } from 'vitest';
import { ForbiddenActionError } from '@/core/errors/forbidden-action.error';
import { InMemorySlotBoardReader } from '@test/in-memory/in-memory-slot-board.reader';
import { makeReadSideWorld } from '@test/support/read-side-world';
import { admin, agent } from '@test/support/reservations-world';
import { GetSlotBoardUseCase } from './get-slot-board.use-case';

function setup() {
  const w = makeReadSideWorld();
  const reader = new InMemorySlotBoardReader(w.slots, w.resources, w.reservations);
  return { w, useCase: new GetSlotBoardUseCase(reader) };
}

type Board = {
  resource: { slug: string };
  slots: {
    slot: { id: { toString(): string } };
    status: string;
    pendingCount: number;
    reservationId: string | null;
  }[];
}[];

async function board(useCase: GetSlotBoardUseCase, date = '2026-12-18') {
  const result = await useCase.execute({ actor: admin, date });
  return (result.value as { board: Board }).board;
}

describe('GetSlotBoardUseCase', () => {
  it('AGENT recebe ForbiddenActionError', async () => {
    const { useCase } = setup();

    const result = await useCase.execute({ actor: agent, date: '2026-12-18' });

    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(ForbiddenActionError);
  });

  it('marca PENDING com pendingCount=3 e CONFIRMED com reservationId', async () => {
    const { w, useCase } = setup();
    const r = w.addResource();
    const pendingSlot = w.addSlot(r.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    const confirmedSlot = w.addSlot(r.id, '2026-12-18T15:00:00Z', '2026-12-18T16:00:00Z');
    for (let i = 0; i < 3; i++) w.addReservation(pendingSlot.id, { status: 'PENDING' });
    const confirmed = w.addReservation(confirmedSlot.id, { status: 'CONFIRMED' });

    const [row] = await board(useCase);

    expect(row?.slots[0]).toMatchObject({
      status: 'PENDING',
      pendingCount: 3,
      reservationId: null,
    });
    expect(row?.slots[1]).toMatchObject({
      status: 'CONFIRMED',
      pendingCount: 0,
      reservationId: confirmed.id.toString(),
    });
  });

  it.each(['CHECKED_IN', 'COMPLETED'] as const)(
    'o ocupante %s aparece com seu status',
    async (status) => {
      const { w, useCase } = setup();
      const r = w.addResource();
      const slot = w.addSlot(r.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
      w.addReservation(slot.id, { status });

      const [row] = await board(useCase);

      expect(row?.slots[0]?.status).toBe(status);
    },
  );

  it('o ocupante vence pendentes; pendentes vencem canceladas; só canceladas dá CANCELLED; vazio dá FREE', async () => {
    const { w, useCase } = setup();
    const r = w.addResource();
    const occupied = w.addSlot(r.id, '2026-12-18T10:00:00Z', '2026-12-18T11:00:00Z');
    const pending = w.addSlot(r.id, '2026-12-18T12:00:00Z', '2026-12-18T13:00:00Z');
    const cancelled = w.addSlot(r.id, '2026-12-18T14:00:00Z', '2026-12-18T15:00:00Z');
    const free = w.addSlot(r.id, '2026-12-18T16:00:00Z', '2026-12-18T17:00:00Z');
    w.addReservation(occupied.id, { status: 'PENDING' });
    w.addReservation(occupied.id, { status: 'CONFIRMED' });
    w.addReservation(pending.id, { status: 'CANCELLED' });
    w.addReservation(pending.id, { status: 'PENDING' });
    w.addReservation(cancelled.id, { status: 'CANCELLED' });

    const [row] = await board(useCase);

    expect(row?.slots.map((s) => [s.slot.id.toString(), s.status])).toEqual([
      [occupied.id.toString(), 'CONFIRMED'],
      [pending.id.toString(), 'PENDING'],
      [cancelled.id.toString(), 'CANCELLED'],
      [free.id.toString(), 'FREE'],
    ]);
    expect(row?.slots[0]?.pendingCount).toBe(1);
  });

  it('CANCELLED traz o id da cancelada mais recente; PENDING e FREE ficam sem id', async () => {
    const { w, useCase } = setup();
    const r = w.addResource();
    const cancelled = w.addSlot(r.id, '2026-12-18T14:00:00Z', '2026-12-18T15:00:00Z');
    w.addReservation(cancelled.id, {
      status: 'CANCELLED',
      cancelledAt: new Date('2026-12-17T18:00:00Z'),
    });
    const older = w.addReservation(cancelled.id, {
      status: 'CANCELLED',
      cancelledAt: new Date('2026-12-17T09:00:00Z'),
    });
    const latest = w.addReservation(cancelled.id, {
      status: 'CANCELLED',
      cancelledAt: new Date('2026-12-17T20:00:00Z'),
    });

    const [row] = await board(useCase);

    expect(row?.slots[0]).toMatchObject({
      status: 'CANCELLED',
      reservationId: latest.id.toString(),
    });
    expect(older.id.toString()).not.toBe(latest.id.toString());
  });

  it('exclui slots removidos e slots de outros dias (fronteira de São Paulo)', async () => {
    const { w, useCase } = setup();
    const r = w.addResource();
    w.addSlot(r.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z', {
      deletedAt: new Date('2026-12-17T10:00:00Z'),
    });
    const lateNight = w.addSlot(r.id, '2026-12-18T02:30:00Z', '2026-12-18T03:00:00Z'); // 23:30 BRT dia 17
    w.addSlot(r.id, '2026-12-17T00:30:00Z', '2026-12-17T01:00:00Z'); // 21:30 BRT dia 16

    const [row] = await board(useCase, '2026-12-17');

    expect(row?.slots.map((s) => s.slot.id.toString())).toEqual([lateNight.id.toString()]);
  });

  it('ordena recursos por tipo e nome e slots por início', async () => {
    const { w, useCase } = setup();
    const hangar = w.addResource({ slug: 'h', name: 'Hangar', type: 'HANGAR' });
    const gateB = w.addResource({ slug: 'gb', name: 'Portão B', type: 'GATE' });
    const gateA = w.addResource({ slug: 'ga', name: 'Portão A', type: 'GATE' });
    const late = w.addSlot(gateA.id, '2026-12-18T15:00:00Z', '2026-12-18T16:00:00Z');
    const early = w.addSlot(gateA.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    w.addSlot(gateB.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    w.addSlot(hangar.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');

    const rows = await board(useCase);

    expect(rows.map((r) => r.resource.slug)).toEqual(['ga', 'gb', 'h']);
    expect(rows[0]?.slots.map((s) => s.slot.id.toString())).toEqual([
      early.id.toString(),
      late.id.toString(),
    ]);
  });
});
