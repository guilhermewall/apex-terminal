import { describe, expect, it, vi } from 'vitest';
import type { PublicSearch } from './search';

/*
 * Arquivo à parte de availability.spec.ts de propósito: lá o `beforeEach` faz `mockReset()`, e
 * neste Vitest um mock resetado que devolve promessa rejeitada falha o teste mesmo quando a
 * rejeição é tratada. Aqui cada teste só troca a implementação.
 */
const apiFetchMock = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }));

// vi.mock é içado acima das declarações: a classe também precisa ser.
const { RedirectSignal } = vi.hoisted(() => ({ RedirectSignal: class extends Error {} }));
vi.mock('next/navigation', () => ({
  unstable_rethrow: (error: unknown) => {
    if (error instanceof RedirectSignal) throw error;
  },
}));

import { loadPublicAvailabilitySafe } from './availability';

const NOW = new Date('2026-12-17T15:00:00.000Z');
const SEARCH: PublicSearch = { type: 'ALL', date: '2026-12-17', period: 'any', people: 2 };

describe('loadPublicAvailabilitySafe (R5)', () => {
  it('API fora: devolve null em vez de derrubar a Home', async () => {
    apiFetchMock.mockImplementation(async () => {
      throw new Error('fetch failed');
    });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(loadPublicAvailabilitySafe(SEARCH, NOW)).resolves.toBeNull();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('erros de controle do Next (redirect, notFound) passam adiante', async () => {
    const signal = new RedirectSignal('NEXT_REDIRECT');
    apiFetchMock.mockImplementation(async () => {
      throw signal;
    });
    await expect(loadPublicAvailabilitySafe(SEARCH, NOW)).rejects.toBe(signal);
  });

  it('API no ar: o mesmo resultado do loader', async () => {
    apiFetchMock.mockImplementation(async (path: string) => {
      if (path === '/resources') {
        return [
          {
            id: 'gate',
            slug: 'gate',
            name: 'Gate',
            type: 'GATE',
            capacity: 16,
            capacityLabel: null,
            location: '',
            description: '',
            amenities: [],
            coverImage: '/x.webp',
            gallery: [],
          },
        ];
      }
      return path.includes('date=2026-12-17')
        ? [
            {
              id: 'g',
              resourceId: 'gate',
              startsAt: '2026-12-17T20:00:00.000Z',
              endsAt: '2026-12-17T21:00:00.000Z',
              available: true,
            },
          ]
        : [];
    });
    const result = await loadPublicAvailabilitySafe(SEARCH, NOW);
    expect(result?.nextFree?.slotId).toBe('g');
  });
});
