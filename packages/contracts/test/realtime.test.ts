import { describe, expect, it } from 'vitest';
import {
  ErrorCode,
  realtimeEventSchema,
  realtimeStreamQuery,
  revalidateRequestSchema,
} from '../src';

const event = {
  type: 'slot.created',
  slotId: '0b9d6a52-7c5e-4d8a-9d55-2f5c6a1e3b10',
  reservationId: null,
  occurredAt: '2026-12-18T12:00:00.000Z',
};

describe('realtimeEventSchema', () => {
  it('aceita um evento só com tipo, ids e hora', () => {
    expect(realtimeEventSchema.parse(event)).toEqual(event);
  });

  it('recusa tipo fora da lista fechada', () => {
    expect(realtimeEventSchema.safeParse({ ...event, type: 'user.created' }).success).toBe(false);
  });

  it('descarta qualquer campo extra (nenhum dado pessoal sai no payload)', () => {
    const parsed = realtimeEventSchema.parse({ ...event, passengerName: 'Fulano' });
    expect(Object.keys(parsed).sort()).toEqual(['occurredAt', 'reservationId', 'slotId', 'type']);
  });
});

describe('realtimeStreamQuery', () => {
  it('o ticket é opcional no schema (a ausência vira 401 no controller, não 422)', () => {
    expect(realtimeStreamQuery.safeParse({}).success).toBe(true);
    expect(realtimeStreamQuery.safeParse({ ticket: 'abc' }).success).toBe(true);
    expect(realtimeStreamQuery.safeParse({ ticket: ['a', 'b'] }).success).toBe(false);
  });
});

describe('catálogo', () => {
  it('tem TOO_MANY_STREAMS', () => {
    expect(ErrorCode.TOO_MANY_STREAMS).toBe('TOO_MANY_STREAMS');
  });
});

describe('revalidateRequestSchema', () => {
  it('aceita uma ou duas tags da lista fechada', () => {
    expect(revalidateRequestSchema.safeParse({ tags: ['slots'] }).success).toBe(true);
    expect(revalidateRequestSchema.safeParse({ tags: ['slots', 'resources'] }).success).toBe(true);
  });

  it.each([
    { tags: [] },
    { tags: ['slots', 'resources', 'slots'] },
    { tags: ['reservations'] },
    { tags: 'slots' },
    {},
  ])('recusa %j', (body) => {
    expect(revalidateRequestSchema.safeParse(body).success).toBe(false);
  });
});
