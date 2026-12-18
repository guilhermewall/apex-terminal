import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';

const apiFetch = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

import { loadSlotBoard } from './board-data';

const now = new Date('2026-12-17T17:52:00Z');
const board = { date: '2026-12-17', resources: [] };

beforeEach(() => {
  apiFetch.mockReset();
});

describe('loadSlotBoard', () => {
  it('pede o board do dia com o token e sem cache', async () => {
    apiFetch.mockResolvedValue(board);
    const result = await loadSlotBoard('2026-12-17', 'tok', now);
    expect(result).toEqual({ kind: 'ok', board, fetchedAt: now.toISOString() });
    const [path, options] = apiFetch.mock.calls[0]!;
    expect(path).toBe('/slots/board?date=2026-12-17');
    expect(options).toMatchObject({ accessToken: 'tok', cache: 'no-store' });
  });

  it.each([
    [{ status: 0, code: 'NETWORK_ERROR', message: 'x' }, 'network'],
    [{ status: 503, code: 'INTERNAL_ERROR', message: 'x' }, 'network'],
    [{ status: 401, code: 'UNAUTHENTICATED', message: 'x' }, 'unauthenticated'],
    [{ status: 403, code: 'FORBIDDEN_ACTION', message: 'x' }, 'forbidden'],
    [{ status: 400, code: 'VALIDATION_ERROR', message: 'x' }, 'invalid'],
  ] as const)('erro da API %j vira %s', async (init, kind) => {
    apiFetch.mockImplementation(async () => {
      throw new ApiError(init as ConstructorParameters<typeof ApiError>[0]);
    });
    expect(await loadSlotBoard('2026-12-17', 'tok', now)).toEqual({ kind });
  });

  it('outro erro sobe (vai para o error.tsx)', async () => {
    const boom = new Error('boom');
    apiFetch.mockImplementation(async () => {
      throw boom;
    });
    await expect(loadSlotBoard('2026-12-17', 'tok', now)).rejects.toBe(boom);
  });
});
