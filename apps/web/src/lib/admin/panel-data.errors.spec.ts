import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import { board, S_CHECKIN, S_PENDING } from './board.fixtures';

/*
 * Falhas da API num arquivo à parte e sem `mockReset`: com `mockReset` no beforeEach, um mock async
 * que rejeita derruba o teste no Vitest mesmo quando o erro é tratado (o mesmo contorno da Tarefa 3).
 * Cada teste usa `mockImplementationOnce`.
 */
const apiFetch = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

import { loadPanel } from './panel-data';

const now = new Date('2026-12-17T17:52:00Z');
const session = { accessToken: 'tok' };
const fail = (init: ConstructorParameters<typeof ApiError>[0]) =>
  apiFetch.mockImplementationOnce(async () => {
    throw new ApiError(init);
  });

describe('loadPanel, falhas', () => {
  it.each([
    [{ status: 0, code: 'NETWORK_ERROR', message: 'x' }],
    [{ status: 503, code: 'INTERNAL_ERROR', message: 'x' }],
    [{ status: 400, code: 'VALIDATION_ERROR', message: 'x' }],
  ] as const)('pendente com %j: o painel avisa e oferece tentar de novo', async (init) => {
    fail(init as ConstructorParameters<typeof ApiError>[0]);
    expect(
      await loadPanel({ kind: 'slot', slotId: S_PENDING }, board, session, { now }),
    ).toMatchObject({
      kind: 'unavailable',
      title: 'Não foi possível carregar os detalhes deste slot.',
      retryLabel: 'Tentar novamente',
    });
  });

  it('reserva 404: mensagem legível', async () => {
    fail({ status: 404, code: 'RESERVATION_NOT_FOUND', message: 'x' });
    expect(
      await loadPanel({ kind: 'slot', slotId: S_CHECKIN }, board, session, { now }),
    ).toMatchObject({
      kind: 'unavailable',
      title: 'Não encontramos a reserva deste slot.',
    });
  });

  it('401: a página manda para o login', async () => {
    fail({ status: 401, code: 'UNAUTHENTICATED', message: 'x' });
    expect(await loadPanel({ kind: 'slot', slotId: S_CHECKIN }, board, session, { now })).toEqual({
      kind: 'unauthenticated',
    });
  });

  it('erro inesperado também não derruba o mapa', async () => {
    apiFetch.mockImplementationOnce(async () => {
      throw new Error('boom');
    });
    expect(
      await loadPanel({ kind: 'slot', slotId: S_CHECKIN }, board, session, { now }),
    ).toMatchObject({
      kind: 'unavailable',
      retryLabel: 'Tentar novamente',
    });
  });
});
