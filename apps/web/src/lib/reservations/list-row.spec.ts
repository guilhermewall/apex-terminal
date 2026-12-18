import type { ReservationResponse, ResourceType } from '@apex/contracts';
import { describe, expect, it } from 'vitest';
import { dayStripLabel, listDayTitle, toListRow } from './list-row';

function reservation(over: {
  type?: ResourceType;
  name?: string;
  capacity?: number | null;
  capacityLabel?: string | null;
  partySize?: number | null;
  registration?: string | null;
  startsAt?: string;
  endsAt?: string;
}): ReservationResponse {
  return {
    id: 'a3f2c1d0-0000-4000-8000-000000000001',
    code: 'APX-7Q2K',
    status: 'CONFIRMED',
    isExpired: false,
    partySize: over.partySize === undefined ? 5 : over.partySize,
    notes: null,
    passenger: {
      fullName: 'Helena Prado',
      document: '***.***.***-09',
      email: 'h***@exemplo.com',
      aircraftRegistration: over.registration === undefined ? 'PR-HLP' : over.registration,
    },
    slot: {
      id: 's1',
      resourceId: 'r1',
      startsAt: over.startsAt ?? '2026-12-17T12:00:00Z',
      endsAt: over.endsAt ?? '2026-12-17T13:00:00Z',
    },
    resource: {
      id: 'r1',
      slug: 'sala-vip-aurora',
      name: over.name ?? 'Sala VIP Aurora',
      type: over.type ?? 'VIP_LOUNGE',
      capacity: over.capacity === undefined ? 12 : over.capacity,
      capacityLabel: over.capacityLabel ?? null,
      location: 'Terminal 1',
      description: '',
      amenities: [],
      coverImage: '/x.webp',
      gallery: [],
    },
    createdBy: { id: 'u1', name: 'Marina Alves' },
    cancellationReason: null,
    createdAt: '2026-12-10T12:00:00Z',
    updatedAt: '2026-12-10T12:00:00Z',
    confirmedAt: null,
    checkedInAt: null,
    completedAt: null,
    cancelledAt: null,
  } as ReservationResponse;
}

describe('toListRow', () => {
  it('sala VIP: horário em São Paulo, tipo com capacidade, pessoas e matrícula', () => {
    const row = toListRow(reservation({}));
    expect(row).toMatchObject({
      href: '/reservations/a3f2c1d0-0000-4000-8000-000000000001',
      code: 'APX-7Q2K',
      start: '09:00',
      end: '10:00',
      resourceName: 'Sala VIP Aurora',
      resourceType: 'VIP_LOUNGE',
      typeLine: 'Sala VIP, até 12',
      passengerName: 'Helena Prado',
      registration: 'PR-HLP',
      people: '5',
      status: 'CONFIRMED',
      mobileLine: 'Helena Prado, 5 pessoas',
    });
  });

  it('hangar: pessoas "—", capacidade em texto, matrícula no celular', () => {
    const row = toListRow(
      reservation({
        type: 'HANGAR',
        name: 'Hangar 3',
        capacity: null,
        capacityLabel: '1 aeronave',
        partySize: null,
        registration: 'PS-RTV',
      }),
    );
    expect(row.typeLine).toBe('Hangar, 1 aeronave');
    expect(row.people).toBe('—');
    expect(row.mobileLine).toBe('Helena Prado, PS-RTV');
  });

  it('serviço: só o tipo, pessoas "—", só o nome no celular', () => {
    const row = toListRow(
      reservation({ type: 'FUEL', capacity: null, partySize: null, registration: 'PR-CHR' }),
    );
    expect(row.typeLine).toBe('Combustível');
    expect(row.people).toBe('—');
    expect(row.mobileLine).toBe('Helena Prado');
    expect(toListRow(reservation({ type: 'CATERING', capacity: null })).typeLine).toBe('Catering');
    expect(toListRow(reservation({ type: 'HANDLING', capacity: null })).typeLine).toBe('Handling');
  });

  it('gate e "1 pessoa" no singular', () => {
    const row = toListRow(reservation({ type: 'GATE', capacity: 16, partySize: 1 }));
    expect(row.typeLine).toBe('Gate, até 16');
    expect(row.mobileLine).toBe('Helena Prado, 1 pessoa');
  });

  it('sem matrícula: nada de linha vazia', () => {
    expect(toListRow(reservation({ registration: null })).registration).toBeNull();
  });

  it('slot às 22:30 de Brasília (01:30Z do dia seguinte) mostra 22:30, não 01:30', () => {
    const row = toListRow(
      reservation({ startsAt: '2026-12-18T01:30:00Z', endsAt: '2026-12-18T02:00:00Z' }),
    );
    expect(row.start).toBe('22:30');
    expect(row.end).toBe('23:00');
  });

  it('nome acessível do link diz qual reserva abre', () => {
    expect(toListRow(reservation({})).linkLabel).toBe(
      'APX-7Q2K, Sala VIP Aurora às 09:00, Helena Prado',
    );
  });
});

describe('rótulos de dia', () => {
  it('título da faixa: "quinta, 17 dez" (dia da semana sem "-feira")', () => {
    expect(listDayTitle('2026-12-17')).toBe('quinta, 17 dez');
    expect(listDayTitle('2026-12-19')).toBe('sábado, 19 dez');
    expect(listDayTitle('2026-12-20')).toBe('domingo, 20 dez');
  });

  it('faixa de dias do celular: "seg", 14, "seg, 14 de dezembro"', () => {
    expect(dayStripLabel('2026-12-14')).toEqual({
      weekday: 'seg',
      day: '14',
      aria: 'seg, 14 de dezembro',
    });
    expect(dayStripLabel('2026-12-19').weekday).toBe('sáb');
    expect(dayStripLabel('2027-01-03')).toEqual({
      weekday: 'dom',
      day: '3',
      aria: 'dom, 3 de janeiro',
    });
  });
});
