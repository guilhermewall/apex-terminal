import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';

/*
 * Arquivo à parte de resource-page.spec.ts de propósito: lá o `beforeEach` faz `mockReset()`, e
 * neste Vitest um mock resetado que devolve promessa rejeitada falha o teste mesmo quando a
 * rejeição é tratada. Aqui cada teste só troca a implementação.
 */
const apiFetchMock = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }));
vi.mock('@/lib/resources/photo', () => ({ resolveGalleryPhotos: () => [] }));

import { loadResourcePage } from './resource-page';

const NOW = new Date('2026-12-17T15:00:00.000Z');
const SEARCH = { date: '2026-12-17', people: 2 } as const;

describe('loadResourcePage: falhas da API', () => {
  it('404 (slug desconhecido) dá null, e a página chama notFound()', async () => {
    apiFetchMock.mockImplementation(async () => {
      throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'x' });
    });
    await expect(loadResourcePage('nao-existe', SEARCH, NOW)).resolves.toBeNull();
  });

  it('outros erros (API fora) seguem para o error boundary', async () => {
    const failure = new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'fora' });
    apiFetchMock.mockImplementation(async () => {
      throw failure;
    });
    await expect(loadResourcePage('sala-vip-aurora', SEARCH, NOW)).rejects.toBe(failure);
  });
});
