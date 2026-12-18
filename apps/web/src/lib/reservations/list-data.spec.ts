import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';

const apiFetch = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

import { loadReservationsList } from './list-data';

const page = (total: number, data: unknown[] = []) => ({
  data,
  meta: { page: 1, pageSize: 10, total, totalPages: Math.ceil(total / 10) },
});

/** Responde pelo status pedido: a lista (sem pageSize=1) e as contagens (pageSize=1). */
function respond(byStatus: Record<string, number>, listTotal = 3) {
  apiFetch.mockImplementation(async (path: string) => {
    const q = new URL(path, 'http://api').searchParams;
    if (q.get('pageSize') === '1') return page(byStatus[q.get('status') ?? ''] ?? 0);
    return page(listTotal);
  });
}

const now = new Date('2026-12-17T17:52:00Z');

beforeEach(() => {
  apiFetch.mockReset();
});

/** Cada chamada rejeita com um erro novo (como o apiFetch real faz). */
const failWith = (init: ConstructorParameters<typeof ApiError>[0]) =>
  apiFetch.mockImplementation(async () => {
    throw new ApiError(init);
  });

describe('loadReservationsList', () => {
  it('pede a lista do dia com status e página, sem cache e com o token', async () => {
    respond({ PENDING: 2 });
    await loadReservationsList({ status: 'PENDING', date: '2026-12-17', page: 2 }, 'tok', now);
    const listCall = apiFetch.mock.calls.find(([path]) => !/pageSize=1(&|$)/.test(String(path)))!;
    expect(listCall[0]).toBe('/reservations?date=2026-12-17&page=2&pageSize=10&status=PENDING');
    expect(listCall[1]).toMatchObject({ accessToken: 'tok', cache: 'no-store' });
  });

  it('conta cada status do dia (as abas) e soma "Todas"', async () => {
    respond({ PENDING: 3, CONFIRMED: 2, CHECKED_IN: 1, COMPLETED: 0, CANCELLED: 4 });
    const result = await loadReservationsList({ date: '2026-12-17', page: 1 }, 'tok', now);
    expect(result.kind).toBe('ok');
    if (result.kind !== 'ok') return;
    expect(result.counts).toEqual({
      ALL: 10,
      PENDING: 3,
      CONFIRMED: 2,
      CHECKED_IN: 1,
      COMPLETED: 0,
      CANCELLED: 4,
    });
    for (const [path, options] of apiFetch.mock.calls) {
      expect(String(path)).toContain('date=2026-12-17');
      expect(options).toMatchObject({ cache: 'no-store' });
    }
    expect(result.fetchedAt).toBe(now.toISOString());
  });

  it('falha de rede (o apiFetch já tentou 3 vezes) vira o estado de erro, não exceção', async () => {
    failWith({ status: 0, code: 'NETWORK_ERROR', message: 'sem rede' });
    expect(await loadReservationsList({ date: '2026-12-17', page: 1 }, 'tok', now)).toEqual({
      kind: 'network',
    });
  });

  it('5xx da API também é "não foi possível atualizar"', async () => {
    failWith({ status: 503, code: 'INTERNAL_ERROR', message: 'fora' });
    expect(await loadReservationsList({ date: '2026-12-17', page: 1 }, 'tok', now)).toEqual({
      kind: 'network',
    });
  });

  it('401 vira sessão expirada; outros erros sobem para o error boundary', async () => {
    failWith({ status: 401, code: 'UNAUTHENTICATED', message: 'x' });
    await expect(
      loadReservationsList({ date: '2026-12-17', page: 1 }, 'tok', now),
    ).resolves.toEqual({ kind: 'unauthenticated' });

    failWith({ status: 403, code: 'FORBIDDEN_ACTION', message: 'x' });
    await expect(
      loadReservationsList({ date: '2026-12-17', page: 1 }, 'tok', now),
    ).rejects.toMatchObject({ code: 'FORBIDDEN_ACTION' });
  });

  it('a API recusa os parâmetros da lista (400/422 de validação): "invalid", não error.tsx', async () => {
    for (const status of [400, 422]) {
      failWith({ status, code: 'VALIDATION_ERROR', message: 'x' });
      await expect(
        loadReservationsList({ date: '2026-12-17', page: 1 }, 'tok', now),
      ).resolves.toEqual({ kind: 'invalid' });
    }
  });

  it('uma contagem que falha só some da aba (e do "Todas"); a lista continua', async () => {
    apiFetch.mockImplementation(async (path: string) => {
      const q = new URL(path, 'http://api').searchParams;
      if (q.get('pageSize') !== '1') return page(3);
      if (q.get('status') === 'CONFIRMED') {
        throw new ApiError({ status: 503, code: 'INTERNAL_ERROR', message: 'fora' });
      }
      return page(1);
    });
    const result = await loadReservationsList({ date: '2026-12-17', page: 1 }, 'tok', now);
    expect(result.kind).toBe('ok');
    if (result.kind !== 'ok') return;
    expect(result.counts).toEqual({ PENDING: 1, CHECKED_IN: 1, COMPLETED: 1, CANCELLED: 1 });
    expect(result.meta.total).toBe(3);
  });

  it('só a lista falhando vira "network", mesmo com as contagens ok', async () => {
    apiFetch.mockImplementation(async (path: string) => {
      const q = new URL(path, 'http://api').searchParams;
      if (q.get('pageSize') === '1') return page(1);
      throw new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'sem rede' });
    });
    expect(await loadReservationsList({ date: '2026-12-17', page: 1 }, 'tok', now)).toEqual({
      kind: 'network',
    });
  });
});
