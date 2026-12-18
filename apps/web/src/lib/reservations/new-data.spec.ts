import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';

const apiFetchMock = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }));

import { resolveNewReservation } from './new-data';

const SLOT_ID = '6f1c2a5e-8b1d-4c3a-9e2f-1a2b3c4d5e6f';
const NOW = new Date('2026-12-17T15:00:00.000Z'); // 12:00 em São Paulo
const TODAY = '2026-12-17';
const GATE_E2 = {
  id: 'r-e2',
  slug: 'gate-e2',
  name: 'Gate E2',
  type: 'GATE',
  capacity: 16,
  capacityLabel: null,
  location: 'Terminal 1',
  description: '',
  amenities: [],
  coverImage: '/r.jpg',
  gallery: [],
};
const slot = (over: Record<string, unknown> = {}) => ({
  id: SLOT_ID,
  resourceId: 'r-e2',
  startsAt: '2026-12-18T17:30:00.000Z',
  endsAt: '2026-12-18T18:30:00.000Z',
  available: true,
  resource: GATE_E2,
  ...over,
});

beforeEach(() => apiFetchMock.mockReset());

describe('resolveNewReservation', () => {
  it('sem slotId: o dia da URL (nunca antes de hoje) e o recurso da URL', async () => {
    expect(await resolveNewReservation({ date: '2026-12-20', resourceId: 'r-1' }, NOW)).toEqual({
      date: '2026-12-20',
      resourceId: 'r-1',
    });
    expect(await resolveNewReservation({ date: '2026-12-01' }, NOW)).toEqual({ date: TODAY });
    expect(await resolveNewReservation({}, NOW)).toEqual({ date: TODAY });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('slotId livre: recurso, dia (em São Paulo) e horário pré-selecionados, via GET /slots/:id', async () => {
    apiFetchMock.mockResolvedValueOnce(slot());
    expect(await resolveNewReservation({ slotId: SLOT_ID, resourceId: 'outro' }, NOW)).toEqual({
      date: '2026-12-18',
      resourceId: 'r-e2',
      slotId: SLOT_ID,
    });
    expect(apiFetchMock.mock.calls[0]![0]).toBe(`/slots/${SLOT_ID}`);
    expect(apiFetchMock.mock.calls[0]![1].accessToken).toBeUndefined();
  });

  it('slotId ocupado: aviso, o dia do slot e nada selecionado', async () => {
    apiFetchMock.mockResolvedValueOnce(slot({ available: false }));
    expect(await resolveNewReservation({ slotId: SLOT_ID, resourceId: 'r-e2' }, NOW)).toEqual({
      date: '2026-12-18',
      notice: {
        title: 'O Gate E2 das 14:30 já foi confirmado para outra reserva.',
        detail: 'Escolha outro horário. Os horários abaixo já estão atualizados.',
      },
    });
  });

  it('slotId que já começou: aviso e hoje', async () => {
    apiFetchMock.mockResolvedValueOnce(
      slot({
        available: false,
        startsAt: '2026-12-17T14:00:00.000Z',
        endsAt: '2026-12-17T15:30:00.000Z',
      }),
    );
    expect(await resolveNewReservation({ slotId: SLOT_ID }, NOW)).toEqual({
      date: TODAY,
      notice: {
        title: 'O horário das 11:00 do Gate E2 já começou.',
        detail: 'Escolha outro horário.',
      },
    });
  });

  it('slotId removido ou desconhecido (404): aviso e hoje', async () => {
    apiFetchMock.mockRejectedValueOnce(
      new ApiError({ status: 404, code: 'SLOT_NOT_FOUND', message: 'x' }),
    );
    expect(await resolveNewReservation({ slotId: SLOT_ID, date: '2026-12-20' }, NOW)).toEqual({
      date: '2026-12-20',
      notice: { title: 'Este horário foi removido da agenda.', detail: 'Escolha outro horário.' },
    });
  });

  it('API fora ao ler o slot: aviso e o formulário sem seleção', async () => {
    apiFetchMock.mockRejectedValueOnce(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' }),
    );
    expect(await resolveNewReservation({ slotId: SLOT_ID }, NOW)).toEqual({
      date: TODAY,
      notice: {
        title: 'Não foi possível abrir o horário do link.',
        detail: 'Escolha o horário abaixo.',
      },
    });
  });
});
