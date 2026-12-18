import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import { RESERVATION } from './detail.fixtures';

const apiFetchMock = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }));
const getSessionMock = vi.fn();
vi.mock('@/lib/auth/session', () => ({ getSession: () => getSessionMock() }));

import { getReservation, getReservationHistory } from './detail-data';

const ID = RESERVATION.id;
const SESSION = { userId: 'u-1', role: 'AGENT', accessToken: 'at.jwt' };

beforeEach(() => {
  apiFetchMock.mockReset();
  getSessionMock.mockReset().mockResolvedValue(SESSION);
});

describe('getReservation', () => {
  it('GET /reservations/:id com o token, sem cache compartilhado', async () => {
    apiFetchMock.mockResolvedValue(RESERVATION);
    expect(await getReservation(ID)).toEqual({ kind: 'ok', reservation: RESERVATION });
    const [path, options] = apiFetchMock.mock.calls[0]!;
    expect(path).toBe(`/reservations/${ID}`);
    expect(options).toMatchObject({ accessToken: 'at.jwt', cache: 'no-store' });
  });

  it('id que não é UUID: não encontrada, sem chamar a API (ela responderia 422)', async () => {
    expect(await getReservation('APX-9F1A')).toEqual({ kind: 'not-found' });
    expect(await getReservation('../auth/me')).toEqual({ kind: 'not-found' });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('404 da API: não encontrada', async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({ status: 404, code: 'RESERVATION_NOT_FOUND', message: 'Não encontrada.' }),
    );
    expect(await getReservation(ID)).toEqual({ kind: 'not-found' });
  });

  it('401 ou sem sessão: login', async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({ status: 401, code: 'TOKEN_EXPIRED', message: 'Expirou.' }),
    );
    expect(await getReservation(ID)).toEqual({ kind: 'unauthenticated' });
    getSessionMock.mockResolvedValue(null);
    expect(await getReservation(ID)).toEqual({ kind: 'unauthenticated' });
  });

  it('rede: propaga (o error boundary mostra a tela de erro)', async () => {
    const failure = new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' });
    apiFetchMock.mockRejectedValue(failure);
    await expect(getReservation(ID)).rejects.toBe(failure);
  });
});

describe('getReservationHistory', () => {
  it('GET /reservations/:id/history', async () => {
    apiFetchMock.mockResolvedValue({ items: [] });
    expect(await getReservationHistory(ID)).toEqual([]);
    expect(apiFetchMock.mock.calls[0]![0]).toBe(`/reservations/${ID}/history`);
  });

  it('id que não é UUID: null sem chamar a API', async () => {
    expect(await getReservationHistory('APX-9F1A')).toBeNull();
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('falha não derruba o Detalhe: null (a seção diz que não carregou)', async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' }),
    );
    expect(await getReservationHistory(ID)).toBeNull();
  });
});
