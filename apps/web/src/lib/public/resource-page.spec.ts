import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiFetchMock = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }));
vi.mock('@/lib/resources/photo', () => ({
  resolveGalleryPhotos: (resource: { name: string; gallery: string[] }) =>
    resource.gallery.map((_, i) => ({ src: null, alt: `${resource.name} ${i + 1}` })),
}));

import { loadResourcePage } from './resource-page';

const NOW = new Date('2026-12-17T15:00:00.000Z'); // 12:00 em São Paulo
const AURORA = {
  id: 'r-aurora',
  slug: 'sala-vip-aurora',
  name: 'Sala VIP Aurora',
  type: 'VIP_LOUNGE',
  capacity: 12,
  capacityLabel: null,
  location: 'Terminal 1, piso superior',
  description: 'Sala de recepção.',
  amenities: ['Wi-Fi dedicado'],
  coverImage: '/resources/sala-vip-aurora/cover.webp',
  gallery: ['/a/1.webp', '/a/2.webp', '/a/3.webp'],
};
// Horários em UTC; São Paulo = UTC−3.
const slot = (id: string, start: string, end: string, available = true) => ({
  id,
  resourceId: 'r-aurora',
  startsAt: `2026-12-17T${start}:00.000Z`,
  endsAt: `2026-12-17T${end}:00.000Z`,
  available,
});

function mockApi(slots: unknown[]) {
  apiFetchMock.mockImplementation(async (path: string) => {
    if (path.startsWith('/resources/')) return AURORA;
    return slots;
  });
}

// Com chaves: um valor devolvido pelo beforeEach vira função de limpeza no Vitest, e o mock
// (que o mockReset devolve) seria chamado sem argumentos depois de cada teste.
beforeEach(() => {
  apiFetchMock.mockReset();
});

describe('loadResourcePage', () => {
  it('horários do dia em ordem, com rótulo HH:MM–HH:MM e o ocupado marcado', async () => {
    mockApi([
      slot('s-17', '20:00', '21:00', false),
      slot('s-13', '16:00', '17:00'),
      slot('s-15', '18:00', '19:00'),
    ]);
    const page = await loadResourcePage('sala-vip-aurora', { date: '2026-12-17', people: 4 }, NOW);
    expect(page?.times).toEqual([
      { slotId: 's-13', label: '13:00–14:00', start: '13:00', available: true },
      { slotId: 's-15', label: '15:00–16:00', start: '15:00', available: true },
      { slotId: 's-17', label: '17:00–18:00', start: '17:00', available: false },
    ]);
    expect(page?.resource.name).toBe('Sala VIP Aurora');
    expect(page?.date).toBe('2026-12-17');
    expect(page?.people).toBe(4);
    expect(page?.photos).toHaveLength(3);
  });

  it('só fala com endpoints públicos, com publicCache, e pede todos os horários do recurso', async () => {
    mockApi([]);
    await loadResourcePage('sala-vip-aurora', { date: '2026-12-17', people: 2 }, NOW);
    const paths = apiFetchMock.mock.calls.map(([path]) => String(path));
    expect(paths).toEqual([
      '/resources/sala-vip-aurora',
      '/slots?resourceId=r-aurora&date=2026-12-17&availability=all',
    ]);
    for (const [, options] of apiFetchMock.mock.calls) {
      expect(options.next.tags.length).toBeGreaterThan(0);
      expect(options.next.revalidate).toBe(60);
      expect(options.accessToken).toBeUndefined();
    }
    expect(paths.some((p) => p.startsWith('/reservations') || p.includes('board'))).toBe(false);
  });

  it('horário que já começou não aparece (o cache público vale 60 s)', async () => {
    mockApi([slot('s-11', '14:00', '15:00'), slot('s-13', '16:00', '17:00')]);
    const page = await loadResourcePage('sala-vip-aurora', { date: '2026-12-17', people: 2 }, NOW);
    expect(page?.times.map((t) => t.slotId)).toEqual(['s-13']);
  });

  it.each(['..', '.', '%2e', 'A B', 'a/b?c', '', 'Sala-VIP', 'x'.repeat(101)])(
    'slug fora do formato (%j) dá null sem chamar a API (404)',
    async (slug) => {
      mockApi([]);
      await expect(
        loadResourcePage(slug, { date: '2026-12-17', people: 2 }, NOW),
      ).resolves.toBeNull();
      expect(apiFetchMock).not.toHaveBeenCalled();
    },
  );

  it('aceita slug minúsculo com hífens e UUID (também maiúsculo)', async () => {
    mockApi([]);
    for (const slug of [
      'sala-vip-aurora',
      'gate-e1',
      '3f1c2b4a-9d8e-4f7a-8b6c-1a2b3c4d5e6f',
      '3F1C2B4A-9D8E-4F7A-8B6C-1A2B3C4D5E6F',
    ]) {
      await loadResourcePage(slug, { date: '2026-12-17', people: 2 }, NOW);
    }
    expect(
      apiFetchMock.mock.calls.filter(([p]) => String(p).startsWith('/resources/')),
    ).toHaveLength(4);
  });
});
