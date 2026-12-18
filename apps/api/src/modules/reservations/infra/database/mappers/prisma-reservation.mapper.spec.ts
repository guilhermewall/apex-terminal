import type { Reservation as PrismaReservation } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { PrismaReservationMapper } from './prisma-reservation.mapper';

const raw = (over: Partial<PrismaReservation> = {}): PrismaReservation => ({
  id: '11111111-1111-4111-8111-111111111111',
  code: 'APX-K7QM',
  slotId: '22222222-2222-4222-8222-222222222222',
  status: 'CHECKED_IN',
  partySize: 3,
  notes: 'obs',
  passengerName: 'Maria Souza',
  passengerDocument: '52998224725',
  passengerEmail: 'maria@example.com',
  aircraftRegistration: 'PR-ABC',
  createdById: '33333333-3333-4333-8333-333333333333',
  confirmedById: '44444444-4444-4444-8444-444444444444',
  checkedInById: '55555555-5555-4555-8555-555555555555',
  completedById: null,
  cancelledById: null,
  cancellationReason: null,
  cancellationCause: null,
  confirmedAt: new Date('2026-12-17T12:10:00.000Z'),
  checkedInAt: new Date('2026-12-17T12:20:00.000Z'),
  completedAt: null,
  cancelledAt: null,
  createdAt: new Date('2026-12-17T12:00:00.000Z'),
  updatedAt: new Date('2026-12-17T12:20:00.000Z'),
  ...over,
});

describe('PrismaReservationMapper', () => {
  it('toPrisma(toDomain(raw)) devolve exatamente a linha original', () => {
    const original = raw();
    expect(PrismaReservationMapper.toPrisma(PrismaReservationMapper.toDomain(original))).toEqual(
      original,
    );
  });

  it('também preserva uma reserva cancelada, sem tamanho de grupo e sem matrícula', () => {
    const original = raw({
      status: 'CANCELLED',
      partySize: null,
      aircraftRegistration: null,
      notes: null,
      cancelledById: null,
      cancelledAt: new Date('2026-12-17T13:00:00.000Z'),
      cancellationReason: 'Conflito: slot confirmado para APX-ZZZZ',
    });
    expect(PrismaReservationMapper.toPrisma(PrismaReservationMapper.toDomain(original))).toEqual(
      original,
    );
  });

  it('reidrata linhas históricas sem revalidar (e-mail, documento, código e grupo fora das regras de hoje)', () => {
    const historical = raw({
      code: 'LEGACY-1',
      passengerEmail: 'sem-arroba',
      passengerDocument: 'doc-antigo',
      partySize: 99,
      passengerName: '  ',
    });

    const reservation = PrismaReservationMapper.toDomain(historical);

    expect(reservation.code.value).toBe('LEGACY-1');
    expect(reservation.passenger.email.value).toBe('sem-arroba');
    expect(reservation.passenger.document.value).toBe('doc-antigo');
    expect(reservation.passenger.document.kind).toBe('PASSPORT');
    expect(reservation.partySize?.value).toBe(99);
  });

  it('devolve cópias das datas (mutar o resultado não altera a linha)', () => {
    const original = raw();
    const reservation = PrismaReservationMapper.toDomain(original);
    reservation.createdAt.setFullYear(1999);
    expect(original.createdAt.getUTCFullYear()).toBe(2026);
    expect(reservation.createdAt.getUTCFullYear()).toBe(2026);
  });
});
