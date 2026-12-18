import { describe, expect, it } from 'vitest';
import { makeCode } from '@test/factories/make-reservation';
import { makeReservationsReadWorld } from '@test/support/reservations-read-world';
import { agent, viewer } from '@test/support/reservations-world';
import { ListReservationsUseCase } from './list-reservations.use-case';

function setup() {
  const w = makeReservationsReadWorld();
  return { w, useCase: new ListReservationsUseCase(w.details) };
}

type Out = {
  items: { reservation: { id: { toString(): string } } }[];
  total: number;
  page: number;
  pageSize: number;
};

describe('ListReservationsUseCase', () => {
  it('devolve slot, recurso e nome de quem criou em cada item', async () => {
    const { w, useCase } = setup();
    const r = w.addResource({ slug: 'gate', name: 'Portão' });
    const slot = w.addSlot(r.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    w.addReservation(slot.id, { createdBy: 'user-1' });

    const result = await useCase.execute({ actor: viewer, page: 1, pageSize: 20 });

    expect(result.value).toMatchObject({
      total: 1,
      page: 1,
      pageSize: 20,
      items: [
        {
          slot: { id: slot.id },
          resource: { slug: 'gate' },
          createdBy: { id: 'user-1', name: 'Ana Agente' },
        },
      ],
    });
  });

  it('pagina: total conta todos e página além da última volta vazia com total correto', async () => {
    const { w, useCase } = setup();
    const r = w.addResource();
    for (let i = 0; i < 5; i++) {
      const slot = w.addSlot(r.id, `2026-12-18T1${i}:00:00Z`, `2026-12-18T1${i}:30:00Z`);
      w.addReservation(slot.id, { code: makeCode(`APX-K7Q${i + 2}`) });
    }

    const first = await useCase.execute({ actor: agent, page: 1, pageSize: 2 });
    const last = await useCase.execute({ actor: agent, page: 3, pageSize: 2 });
    const beyond = await useCase.execute({ actor: agent, page: 99, pageSize: 2 });

    expect((first.value as Out).items).toHaveLength(2);
    expect((first.value as Out).total).toBe(5);
    expect((last.value as Out).items).toHaveLength(1);
    expect((beyond.value as Out).items).toEqual([]);
    expect((beyond.value as Out).total).toBe(5);
    expect((beyond.value as Out).page).toBe(99);
  });

  it('ordena por início do slot e depois por criação', async () => {
    const { w, useCase } = setup();
    const r = w.addResource();
    const late = w.addSlot(r.id, '2026-12-18T15:00:00Z', '2026-12-18T16:00:00Z');
    const early = w.addSlot(r.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    const lateRes = w.addReservation(late.id);
    const earlyNew = w.addReservation(early.id, { createdAt: new Date('2026-12-17T13:00:00Z') });
    const earlyOld = w.addReservation(early.id, { createdAt: new Date('2026-12-17T11:00:00Z') });

    const result = await useCase.execute({ actor: agent, page: 1, pageSize: 20 });

    expect((result.value as Out).items.map((i) => i.reservation.id.toString())).toEqual([
      earlyOld.id.toString(),
      earlyNew.id.toString(),
      lateRes.id.toString(),
    ]);
  });

  it('filtra por status e por slotId', async () => {
    const { w, useCase } = setup();
    const r = w.addResource();
    const a = w.addSlot(r.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    const b = w.addSlot(r.id, '2026-12-18T15:00:00Z', '2026-12-18T16:00:00Z');
    const confirmed = w.addReservation(a.id, { status: 'CONFIRMED' });
    w.addReservation(b.id, { status: 'PENDING' });

    const byStatus = await useCase.execute({
      actor: agent,
      status: 'CONFIRMED',
      page: 1,
      pageSize: 20,
    });
    const bySlot = await useCase.execute({
      actor: agent,
      slotId: a.id.toString(),
      page: 1,
      pageSize: 20,
    });

    expect((byStatus.value as Out).items.map((i) => i.reservation.id.toString())).toEqual([
      confirmed.id.toString(),
    ]);
    expect((bySlot.value as Out).total).toBe(1);
  });

  it('filtro de data usa o dia de São Paulo: inclui 23:30 BRT (02:30Z) e exclui 21:30 BRT do dia anterior (00:30Z)', async () => {
    const { w, useCase } = setup();
    const r = w.addResource();
    const inside = w.addSlot(r.id, '2026-12-18T02:30:00Z', '2026-12-18T02:50:00Z');
    const outside = w.addSlot(r.id, '2026-12-17T00:30:00Z', '2026-12-17T01:00:00Z');
    const insideRes = w.addReservation(inside.id);
    w.addReservation(outside.id);

    const result = await useCase.execute({
      actor: agent,
      date: '2026-12-17',
      page: 1,
      pageSize: 20,
    });

    expect((result.value as Out).items.map((i) => i.reservation.id.toString())).toEqual([
      insideRes.id.toString(),
    ]);
    expect((result.value as Out).total).toBe(1);
  });
});
