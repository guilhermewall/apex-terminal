import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';

const apiFetchMock = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }));
vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }));

import { describeDestination, getLoginStub } from './login-stub';

const SLOT_ID = '6f1c1d2e-3b4a-4c5d-8e9f-0a1b2c3d4e5f';
const slot = (over: object = {}) => ({
  id: SLOT_ID,
  resourceId: 'r1',
  // 18:00Z = 15:00 em São Paulo
  startsAt: '2026-12-17T18:00:00.000Z',
  endsAt: '2026-12-17T19:00:00.000Z',
  available: true,
  resource: {
    id: 'r1',
    slug: 'sala-vip-aurora',
    name: 'Sala VIP Aurora',
    type: 'VIP_LOUNGE',
    capacity: 12,
    capacityLabel: 'Até 12 pessoas',
    location: 'Terminal E, piso 2',
    description: '',
    amenities: [],
    coverImage: '/x.jpg',
    gallery: [],
  },
  ...over,
});

beforeEach(() => apiFetchMock.mockReset());

describe('describeDestination', () => {
  it('nomeia para onde a pessoa volta', () => {
    expect(describeDestination('/reservations')).toEqual({ short: 'Reservas', long: 'Reservas' });
    expect(describeDestination('/reservations?date=2026-12-17')).toEqual({
      short: 'Reservas',
      long: 'Reservas de 17 dez',
    });
    expect(describeDestination('/reservations?date=lixo')).toEqual({
      short: 'Reservas',
      long: 'Reservas',
    });
    expect(describeDestination('/reservations/new?slotId=x')).toEqual({
      short: 'Nova reserva',
      long: 'Nova reserva',
    });
    expect(describeDestination('/reservations/abc')).toEqual({
      short: 'a reserva',
      long: 'a reserva',
    });
    expect(describeDestination('/admin/slots?date=2026-12-17')).toEqual({
      short: 'Slots',
      long: 'Slots de 17 dez',
    });
  });
});

describe('getLoginStub', () => {
  it('sem reason nem slot: direto', async () => {
    expect(await getLoginStub({ next: '/reservations', expired: false })).toEqual({
      kind: 'direct',
    });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('reason=expired: canhoto âmbar com o destino derivado do next', async () => {
    expect(await getLoginStub({ next: '/reservations?date=2026-12-17', expired: true })).toEqual({
      kind: 'expired',
      destination: { short: 'Reservas', long: 'Reservas de 17 dez' },
    });
  });

  it('next com /reservations/new?slotId=…: busca o slot no servidor e mostra recurso, dia e hora', async () => {
    apiFetchMock.mockResolvedValueOnce(slot());
    expect(
      await getLoginStub({
        next: `/reservations/new?slotId=${SLOT_ID}&partySize=2`,
        expired: false,
      }),
    ).toEqual({
      kind: 'slot',
      resourceName: 'Sala VIP Aurora',
      people: '2 pessoas',
      day: '17 dez',
      time: '15:00',
    });
    const [path, options] = apiFetchMock.mock.calls[0]!;
    expect(path).toBe(`/slots/${SLOT_ID}`);
    expect(options.accessToken).toBeUndefined();
    expect(options.next).toEqual({ revalidate: 60, tags: ['slots'] });
  });

  it('1 pessoa no singular; sem partySize, ou recurso sem capacidade, sem pessoas', async () => {
    apiFetchMock.mockResolvedValueOnce(slot());
    expect(
      await getLoginStub({
        next: `/reservations/new?slotId=${SLOT_ID}&partySize=1`,
        expired: false,
      }),
    ).toMatchObject({ people: '1 pessoa' });
    apiFetchMock.mockResolvedValueOnce(slot());
    expect(
      await getLoginStub({ next: `/reservations/new?slotId=${SLOT_ID}`, expired: false }),
    ).toMatchObject({ people: null });
    apiFetchMock.mockResolvedValueOnce(
      slot({ resource: { ...slot().resource, type: 'HANGAR', capacity: null } }),
    );
    expect(
      await getLoginStub({
        next: `/reservations/new?slotId=${SLOT_ID}&partySize=3`,
        expired: false,
      }),
    ).toMatchObject({ people: null });
    apiFetchMock.mockResolvedValueOnce(slot());
    expect(
      await getLoginStub({
        next: `/reservations/new?slotId=${SLOT_ID}&partySize=abc`,
        expired: false,
      }),
    ).toMatchObject({ people: null });
  });

  it('slot indisponível, inexistente ou API fora: cai no direto', async () => {
    apiFetchMock.mockResolvedValueOnce(slot({ available: false }));
    expect(
      await getLoginStub({ next: `/reservations/new?slotId=${SLOT_ID}`, expired: false }),
    ).toEqual({ kind: 'direct' });
    apiFetchMock.mockRejectedValueOnce(
      new ApiError({ status: 404, code: 'SLOT_NOT_FOUND', message: 'x' }),
    );
    expect(
      await getLoginStub({ next: `/reservations/new?slotId=${SLOT_ID}`, expired: false }),
    ).toEqual({ kind: 'direct' });
  });

  it('slotId que não é UUID nem vai à API', async () => {
    expect(
      await getLoginStub({ next: '/reservations/new?slotId=../../admin', expired: false }),
    ).toEqual({ kind: 'direct' });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('sessão expirada tem precedência sobre o slot', async () => {
    expect(
      await getLoginStub({ next: `/reservations/new?slotId=${SLOT_ID}`, expired: true }),
    ).toEqual({ kind: 'expired', destination: { short: 'Nova reserva', long: 'Nova reserva' } });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });
});
