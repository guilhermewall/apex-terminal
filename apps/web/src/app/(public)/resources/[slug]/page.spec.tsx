import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResourcePage } from '@/lib/public/resource-page';

const { NotFoundSignal } = vi.hoisted(() => ({ NotFoundSignal: class extends Error {} }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new NotFoundSignal('NEXT_NOT_FOUND');
  },
}));
const getSession = vi.fn();
vi.mock('@/lib/auth/session', () => ({
  getSession: () => getSession(),
  toSessionUser: (session: { accessToken: string }) => {
    const user: Partial<typeof session> = { ...session };
    delete user.accessToken;
    return user;
  },
}));
const loadResourcePage = vi.fn();
vi.mock('@/lib/public/resource-page', () => ({
  loadResourcePage: (...args: unknown[]) => loadResourcePage(...args),
  fetchPublicResource: vi.fn(),
}));

import ResourceGalleryPage from './page';

const photos = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    src: null,
    alt: `Sala VIP Aurora — foto ${i + 1} de ${n}`,
    caption: `Sala VIP Aurora — foto ${i + 1} de ${n}`,
  }));

const PAGE: ResourcePage = {
  resource: {
    id: 'r-aurora',
    slug: 'sala-vip-aurora',
    name: 'Sala VIP Aurora',
    type: 'VIP_LOUNGE',
    capacity: 12,
    capacityLabel: null,
    location: 'Terminal 1, piso superior',
    description: 'Sala de recepção com vista para a pista.',
    amenities: ['Wi-Fi dedicado', 'Bar e café'],
    coverImage: '/c.webp',
    gallery: [],
  },
  photos: photos(8),
  times: [
    { slotId: 's-13', label: '13:00–14:00', start: '13:00', available: true },
    { slotId: 's-17', label: '17:00–18:00', start: '17:00', available: false },
  ],
  date: '2026-12-18',
  people: 4,
};

const page = (
  sp: Record<string, string> = { data: '2026-12-18', pessoas: '4' },
  slug = 'sala-vip-aurora',
) =>
  ResourceGalleryPage({
    params: Promise.resolve({ slug }),
    searchParams: Promise.resolve(sp),
  }) as Promise<ReactElement>;

const NOW = new Date('2026-12-17T15:00:00.000Z');

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  getSession.mockReset();
  getSession.mockResolvedValue(null);
  loadResourcePage.mockReset();
  loadResourcePage.mockResolvedValue(PAGE);
});

describe('ResourceGalleryPage', () => {
  it('lê data e pessoas da URL e passa o slug ao loader', async () => {
    await page({ data: '2026-12-18', pessoas: '4' }, 'gate-e1');
    expect(loadResourcePage).toHaveBeenCalledWith(
      'gate-e1',
      expect.objectContaining({ date: '2026-12-18', people: 4 }),
      expect.any(Date),
    );
  });

  it('slug desconhecido (loader null): notFound()', async () => {
    loadResourcePage.mockResolvedValue(null);
    await expect(page()).rejects.toBeInstanceOf(NotFoundSignal);
  });

  it('título, localização, capacidade, descrição, comodidades e "Horários em 18 dez"', async () => {
    render(await page());
    expect(screen.getByRole('heading', { level: 1, name: 'Sala VIP Aurora' })).toBeInTheDocument();
    expect(screen.getByText('Sala VIP, Terminal 1, piso superior')).toBeInTheDocument();
    expect(screen.getAllByText('Até 12 pessoas').length).toBeGreaterThan(0);
    expect(screen.getByText('Até 12')).toBeInTheDocument();
    expect(screen.getByText('Sala de recepção com vista para a pista.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Comodidades' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Horários em 18 dez' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Uso exclusivo da sala para até 12 pessoas, contando o passageiro.'),
    ).toBeInTheDocument();
  });

  it('"Fechar" (desktop) e "Voltar" (celular) levam à busca de origem na Home', async () => {
    render(await page());
    const back = '/?data=2026-12-18&pessoas=4#recursos';
    expect(screen.getByRole('link', { name: 'Fechar' })).toHaveAttribute('href', back);
    expect(screen.getByRole('link', { name: 'Voltar' })).toHaveAttribute('href', back);
  });

  it('visitante: o horário leva ao login com next para a Nova reserva, com partySize', async () => {
    render(await page());
    const next = encodeURIComponent('/reservations/new?slotId=s-13&partySize=4');
    for (const link of screen.getAllByRole('link', { name: 'Reservar este horário' })) {
      expect(link).toHaveAttribute('href', `/login?next=${next}`);
    }
  });

  it('AGENT: "Usar 13:00" direto para a Nova reserva', async () => {
    getSession.mockResolvedValue({ userId: 'u', role: 'AGENT', accessToken: 'tok' });
    render(await page());
    expect(screen.getByRole('link', { name: 'Usar 13:00' })).toHaveAttribute(
      'href',
      '/reservations/new?slotId=s-13&partySize=4',
    );
  });

  it('VIEWER: sem CTA, com a nota de só leitura', async () => {
    getSession.mockResolvedValue({ userId: 'u', role: 'VIEWER', accessToken: 'tok' });
    render(await page());
    expect(screen.queryByRole('link', { name: /Usar|Reservar|Continuar/ })).toBeNull();
    expect(screen.getByText('Seu acesso é só de leitura.')).toBeInTheDocument();
  });

  it('hangar: sem partySize no destino', async () => {
    getSession.mockResolvedValue({ userId: 'u', role: 'ADMIN', accessToken: 'tok' });
    loadResourcePage.mockResolvedValue({
      ...PAGE,
      resource: { ...PAGE.resource, type: 'HANGAR', capacity: null, capacityLabel: '1 aeronave' },
    });
    render(await page());
    expect(screen.getByRole('link', { name: 'Usar 13:00' })).toHaveAttribute(
      'href',
      '/reservations/new?slotId=s-13',
    );
  });

  it('o token nunca chega à árvore (só o destino de cada horário)', async () => {
    getSession.mockResolvedValue({ userId: 'u', role: 'AGENT', accessToken: 'segredo' });
    const { container } = render(await page());
    expect(container.innerHTML).not.toContain('segredo');
  });

  it('mosaico no desktop e carrossel no celular, com as mesmas fotos', async () => {
    render(await page());
    expect(screen.getByRole('button', { name: 'Ver todas as 8 fotos' })).toBeInTheDocument();
    const carousel = screen.getByRole('region', { name: 'Fotos da Sala VIP Aurora' });
    expect(within(carousel).getAllByText(/foto \d de 8/)).toHaveLength(8);
  });

  it('nenhum loading.tsx na cadeia do segmento: o notFound() precisa sair como HTTP 404', () => {
    // Um loading.tsx acima da página abre um limite de Suspense, a resposta começa a ser
    // transmitida com 200 e o notFound() só troca a interface.
    const app = join(__dirname, '..', '..', '..');
    for (const dir of ['', '(public)', '(public)/resources', '(public)/resources/[slug]']) {
      expect(existsSync(join(app, dir, 'loading.tsx'))).toBe(false);
    }
  });
});
