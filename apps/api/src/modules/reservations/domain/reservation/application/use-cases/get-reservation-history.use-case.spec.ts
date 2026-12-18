import { describe, expect, it } from 'vitest';
import { makeReservationsReadWorld } from '@test/support/reservations-read-world';
import { viewer } from '@test/support/reservations-world';
import { ReservationNotFoundError } from './errors/reservation-not-found.error';
import { GetReservationHistoryUseCase } from './get-reservation-history.use-case';

describe('GetReservationHistoryUseCase', () => {
  it('retorna em ordem cronológica, mesmo se gravado fora de ordem', async () => {
    const w = makeReservationsReadWorld();
    const r = w.addResource();
    const slot = w.addSlot(r.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    const reservation = w.addReservation(slot.id);
    const reservationId = reservation.id.toString();
    await w.history.append({
      reservationId,
      fromStatus: 'PENDING',
      toStatus: 'CONFIRMED',
      actorId: 'agent-1',
      actorKind: 'USER',
      reason: null,
      occurredAt: new Date('2026-12-17T14:00:00Z'),
    });
    await w.history.append({
      reservationId,
      fromStatus: null,
      toStatus: 'PENDING',
      actorId: 'user-1',
      actorKind: 'USER',
      reason: null,
      occurredAt: new Date('2026-12-17T12:00:00Z'),
    });
    await w.history.append({
      reservationId: 'outra',
      fromStatus: null,
      toStatus: 'PENDING',
      actorId: null,
      actorKind: 'SYSTEM',
      reason: null,
      occurredAt: new Date('2026-12-17T13:00:00Z'),
    });

    const result = await new GetReservationHistoryUseCase(w.reservations, w.history).execute({
      actor: viewer,
      reservationId,
    });

    expect(result.isRight()).toBe(true);
    const { entries } = result.value as {
      entries: { toStatus: string; actor: { name: string } | null }[];
    };
    expect(entries.map((e) => e.toStatus)).toEqual(['PENDING', 'CONFIRMED']);
    expect(entries[0]?.actor).toEqual({ id: 'user-1', name: 'Ana Agente' });
  });

  it('entrada do sistema não tem actor', async () => {
    const w = makeReservationsReadWorld();
    const r = w.addResource();
    const slot = w.addSlot(r.id, '2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z');
    const reservation = w.addReservation(slot.id);
    const reservationId = reservation.id.toString();
    await w.history.append({
      reservationId,
      fromStatus: 'PENDING',
      toStatus: 'CANCELLED',
      actorId: null,
      actorKind: 'SYSTEM',
      reason: 'Slot ocupado por outra reserva.',
      occurredAt: new Date('2026-12-17T14:00:00Z'),
    });

    const result = await new GetReservationHistoryUseCase(w.reservations, w.history).execute({
      actor: viewer,
      reservationId,
    });

    expect(result.value).toMatchObject({
      entries: [{ actor: null, actorKind: 'SYSTEM', reason: 'Slot ocupado por outra reserva.' }],
    });
  });

  it('devolve ReservationNotFoundError quando a reserva não existe', async () => {
    const w = makeReservationsReadWorld();

    const result = await new GetReservationHistoryUseCase(w.reservations, w.history).execute({
      actor: viewer,
      reservationId: 'nope',
    });

    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(ReservationNotFoundError);
  });
});

describe('InMemoryReservationHistoryRepository fixtures', () => {
  it('lança quando o actor não está cadastrado nos fixtures (não mascara seed faltando)', async () => {
    const w = makeReservationsReadWorld();
    await w.history.append({
      reservationId: 'r1',
      fromStatus: null,
      toStatus: 'PENDING',
      actorId: 'ghost',
      actorKind: 'USER',
      reason: null,
      occurredAt: new Date(),
    });

    await expect(w.history.listByReservation('r1')).rejects.toThrow(/ghost/);
  });
});
