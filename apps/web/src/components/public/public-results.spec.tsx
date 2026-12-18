import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@/lib/auth/session';
import type { PublicAvailability, PublicResourceCard } from '@/lib/public/availability';
import type { PublicSearch } from '@/lib/public/search';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

import { PublicResults } from './public-results';

const card = (
  id: string,
  type: PublicResourceCard['resource']['type'],
  capacity: number | null,
  over: Partial<PublicResourceCard> = {},
): PublicResourceCard => ({
  resource: {
    id,
    slug: id,
    name: id,
    type,
    capacity,
    capacityLabel: type === 'HANGAR' ? '1 aeronave' : null,
    location: 'Pátio',
    description: '',
    amenities: [],
    coverImage: '/x.webp',
    gallery: [],
  },
  photo: { src: null, alt: id, caption: id },
  overCapacity: capacity !== null && capacity < 2,
  times: [{ slotId: `${id}-1`, time: '13:00' }],
  nextDay: null,
  ...over,
});

const DATA: PublicAvailability = {
  groups: [
    { key: 'VIP', resources: [card('Sala VIP Aurora', 'VIP_LOUNGE', 12)] },
    { key: 'GATE', resources: [card('Gate E1', 'GATE', 16), card('Gate E2', 'GATE', 16)] },
    { key: 'HANGAR', resources: [card('Hangar 1', 'HANGAR', null)] },
    { key: 'SERV', resources: [card('Catering de bordo', 'CATERING', null)] },
  ],
  nextFree: null,
  fetchedAt: '2026-12-17T17:52:00.000Z', // 14:52 em São Paulo
};
const SEARCH: PublicSearch = { type: 'ALL', date: '2026-12-17', period: 'any', people: 2 };
const TODAY = '2026-12-17';

const desktop = () => document.querySelector('[data-results="desktop"]') as HTMLElement;
const mobile = () => document.querySelector('[data-results="mobile"]') as HTMLElement;

function renderResults(
  over: { data?: PublicAvailability | null; search?: PublicSearch; user?: SessionUser | null } = {},
) {
  return render(
    <PublicResults
      availability={over.data === undefined ? DATA : over.data}
      search={over.search ?? SEARCH}
      today={TODAY}
      user={over.user ?? null}
    />,
  );
}

describe('PublicResults', () => {
  it('desktop e celular trocados pelo breakpoint md', () => {
    renderResults();
    expect(desktop()).toHaveClass('hidden', 'md:block');
    expect(mobile()).toHaveClass('md:hidden');
  });

  it('título literal por tipo e pessoas; "Serviços" no celular', () => {
    renderResults({ search: { ...SEARCH, type: 'SERV', people: 1 } });
    expect(within(desktop()).getByRole('heading', { level: 2 })).toHaveTextContent(
      'Serviços de solo livres para 1 pessoa',
    );
    expect(within(mobile()).getByRole('heading', { level: 2 })).toHaveTextContent(
      'Serviços livres para 1 pessoa',
    );
  });

  it('subtítulo do dia e "Atualizado às" com a hora dos dados', () => {
    renderResults();
    expect(
      within(desktop()).getByText(
        'Horários de quinta, 17 de dezembro. Toque num recurso para ver fotos e todos os horários.',
      ),
    ).toBeInTheDocument();
    expect(within(desktop()).getByText('Atualizado às 14:52')).toHaveClass(
      'text-status-checked-in-fg',
    );
    expect(within(mobile()).getByText('Qui, 17 dez, atualizado às 14:52')).toBeInTheDocument();
  });

  it('grupos na ordem, com títulos e descrições; serviços em linhas no celular', () => {
    renderResults();
    expect(
      within(desktop())
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['Salas VIP', 'Gates', 'Hangares', 'Serviços de solo']);
    expect(
      within(desktop()).getByText(
        'Embarque remoto com carro até a aeronave. Cada gate recebe um grupo por vez.',
      ),
    ).toBeInTheDocument();
    const gates = within(mobile()).getByRole('region', { name: 'Gates' });
    expect(within(gates).getByText('Até 16 pessoas cada')).toBeInTheDocument();
    expect(within(mobile()).getByText('1 hangar')).toBeInTheDocument();
    const services = within(mobile()).getByRole('region', { name: 'Serviços de solo' });
    expect(within(services).getByText('Não contam pessoas')).toBeInTheDocument();
    expect(within(services).getByText('1 horário, a partir de 13:00')).toBeInTheDocument();
  });

  it('o filtro de tipo vem dos grupos: só os que chegaram aparecem', () => {
    renderResults({
      data: { ...DATA, groups: DATA.groups.filter((g) => g.key === 'GATE') },
      search: { ...SEARCH, type: 'GATE' },
    });
    expect(
      within(desktop())
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['Gates']);
    expect(within(desktop()).queryByText('Sala VIP Aurora')).toBeNull();
  });

  it('VIEWER: nota de só leitura, horários sem link', () => {
    renderResults({ user: { userId: 'u', role: 'VIEWER', name: 'Lia' } });
    expect(within(desktop()).getByText('Seu acesso é só de leitura.')).toBeInTheDocument();
    expect(within(mobile()).getByText('Seu acesso é só de leitura.')).toBeInTheDocument();
    expect(within(desktop()).queryByRole('link', { name: /^Reservar/ })).toBeNull();
  });

  it('visitante não vê a nota de só leitura', () => {
    renderResults();
    expect(screen.queryByText('Seu acesso é só de leitura.')).toBeNull();
  });

  it('API fora (R5): banner de erro de rede com "Tentar novamente", sem grupos', () => {
    renderResults({ data: null });
    const alerts = screen.getAllByRole('alert');
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toHaveTextContent('Não foi possível carregar os horários livres.');
    expect(alerts[0]).toHaveTextContent('A API não respondeu depois de 3 tentativas.');
    within(alerts[0] as HTMLElement)
      .getByRole('button', { name: 'Tentar novamente' })
      .click();
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
    expect(screen.queryByText(/Atualizado às/)).toBeNull();
  });

  it('nenhum recurso para a busca: aviso em vez de grupos', () => {
    renderResults({ data: { ...DATA, groups: [] } });
    expect(
      within(desktop()).getByText('Nenhum recurso deste tipo no terminal.'),
    ).toBeInTheDocument();
  });
});
