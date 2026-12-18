import { describe, expect, it } from 'vitest';
import { bookingHref } from './booking-href';

const SLOT = '6f1c2a5e-8b1d-4c3a-9e2f-1a2b3c4d5e6f';
const user = (role: 'ADMIN' | 'AGENT' | 'VIEWER') => ({ userId: 'u1', role });

describe('bookingHref', () => {
  it('anônimo: login com next codificado', () => {
    expect(bookingHref(SLOT, 2, null)).toBe(
      `/login?next=%2Freservations%2Fnew%3FslotId%3D${SLOT}%26partySize%3D2`,
    );
  });

  it('AGENT e ADMIN: caminho direto', () => {
    const direct = `/reservations/new?slotId=${SLOT}&partySize=4`;
    expect(bookingHref(SLOT, 4, user('AGENT'))).toBe(direct);
    expect(bookingHref(SLOT, 4, user('ADMIN'))).toBe(direct);
  });

  it('VIEWER: sem link', () => {
    expect(bookingHref(SLOT, 2, user('VIEWER'))).toBeNull();
  });

  it('serviço ou hangar (people null) omite partySize', () => {
    expect(bookingHref(SLOT, null, user('AGENT'))).toBe(`/reservations/new?slotId=${SLOT}`);
    expect(bookingHref(SLOT, null, null)).toBe(
      `/login?next=%2Freservations%2Fnew%3FslotId%3D${SLOT}`,
    );
  });
});
