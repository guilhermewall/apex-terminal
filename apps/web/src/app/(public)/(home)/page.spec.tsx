import { render, screen, within } from '@testing-library/react';
import {
  Children,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
  Suspense,
} from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicAvailability } from '@/lib/public/availability';

const push = vi.fn();
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }) }));
const getSession = vi.fn();
vi.mock('@/lib/auth/session', () => ({
  getSession: () => getSession(),
  toSessionUser: (session: { accessToken: string }) => {
    const user: Partial<typeof session> = { ...session };
    delete user.accessToken;
    return user;
  },
}));
const loadPublicAvailabilitySafe = vi.fn();
vi.mock('@/lib/public/availability', () => ({
  loadPublicAvailabilitySafe: (...args: unknown[]) => loadPublicAvailabilitySafe(...args),
}));
vi.mock('@/lib/resources/photo', () => ({
  resolveHomePhoto: () => ({ src: null, alt: 'Pátio', caption: 'Pátio' }),
}));

import HomePage from './page';

const AVAILABILITY: PublicAvailability = {
  groups: [
    {
      key: 'GATE',
      resources: [
        {
          resource: {
            id: 'r-e1',
            slug: 'gate-e1',
            name: 'Gate E1',
            type: 'GATE',
            capacity: 16,
            capacityLabel: null,
            location: 'Pátio norte',
            description: '',
            amenities: [],
            coverImage: '/x.webp',
            gallery: [],
          },
          photo: { src: null, alt: 'Gate E1', caption: 'Gate E1' },
          overCapacity: false,
          times: [{ slotId: 's-10', time: '10:00' }],
          nextDay: null,
        },
      ],
    },
  ],
  nextFree: null,
  fetchedAt: '2026-12-17T17:52:00.000Z',
};

const page = (sp: Record<string, string> = {}) =>
  HomePage({ searchParams: Promise.resolve(sp) }) as Promise<ReactElement<{ children: ReactNode }>>;

/** Procura na árvore (sem renderizar) o primeiro elemento que satisfaz `match`. */
function find(node: ReactNode, match: (el: ReactElement) => boolean): ReactElement | null {
  let found: ReactElement | null = null;
  Children.forEach(node, (child) => {
    if (found || !isValidElement<{ children?: ReactNode }>(child)) return;
    if (match(child)) found = child;
    else found = find(child.props.children, match);
  });
  return found;
}

/** O jsdom não renderiza Server Components async: resolve os `async` da árvore antes do render. */
async function resolveServerTree(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolveServerTree));
  if (!isValidElement<{ children?: ReactNode }>(node)) return node;
  const { type, props } = node;
  if (typeof type === 'function' && type.constructor.name === 'AsyncFunction') {
    return resolveServerTree(await (type as (p: unknown) => Promise<ReactNode>)(props));
  }
  if (props.children === undefined) return node;
  const children = await resolveServerTree(props.children);
  return cloneElement(node, {}, ...(Array.isArray(children) ? children : [children]));
}

beforeEach(() => {
  getSession.mockReset().mockResolvedValue(null);
  loadPublicAvailabilitySafe.mockReset().mockResolvedValue(AVAILABILITY);
});

describe('HomePage', () => {
  it('a faixa e a busca ficam fora do Suspense; os resultados, num Suspense com chave por resposta', async () => {
    const tree = await page({ tipo: 'GATE', pessoas: '4' });
    const main = find(tree, (el) => el.type === 'main') as ReactElement<{
      id: string;
      children: ReactNode;
    }>;
    expect(main.props.id).toBe('recursos');
    const suspense = find(main.props.children, (el) => el.type === Suspense);
    expect(suspense?.key).toContain(AVAILABILITY.fetchedAt);
    expect(suspense?.key).toContain('GATE');
    // A busca fica fora de <main> (e do limite): continua montada durante a troca.
    const isSearchForm = (el: ReactElement) =>
      typeof el.type === 'function' && el.type.name === 'SearchForm';
    expect(find(tree, isSearchForm)).not.toBeNull();
    expect(find(main.props.children, isSearchForm)).toBeNull();
  });

  it('a chave muda a cada resposta, mesmo com a mesma URL (refresh)', async () => {
    const first = find(await page(), (el) => el.type === Suspense)?.key;
    loadPublicAvailabilitySafe.mockResolvedValue({
      ...AVAILABILITY,
      fetchedAt: '2026-12-17T17:53:00.000Z',
    });
    const second = find(await page(), (el) => el.type === Suspense)?.key;
    expect(first).not.toBe(second);
  });

  it('renderiza busca e resultados com os parâmetros da URL', async () => {
    render(await resolveServerTree(await page({ tipo: 'GATE', pessoas: '4' })));
    const forms = screen.getAllByRole('search', { name: 'Ver disponibilidade' });
    expect(forms).toHaveLength(2);
    expect(within(forms[0] as HTMLElement).getByLabelText('Tipo de recurso')).toHaveValue('GATE');
    const results = document.querySelector('#recursos') as HTMLElement;
    expect(within(results).getAllByText('Gates livres para 4 pessoas')).toHaveLength(2);
    expect(
      within(results).getAllByRole('link', { name: 'Reservar Gate E1 às 10:00' })[0],
    ).toHaveAttribute(
      'href',
      `/login?next=${encodeURIComponent('/reservations/new?slotId=s-10&partySize=4')}`,
    );
  });

  it('com sessão AGENT, o horário vai direto à Nova reserva', async () => {
    getSession.mockResolvedValue({ userId: 'u', role: 'AGENT', accessToken: 'secret' });
    render(await resolveServerTree(await page()));
    expect(screen.getAllByRole('link', { name: 'Reservar Gate E1 às 10:00' })[0]).toHaveAttribute(
      'href',
      '/reservations/new?slotId=s-10&partySize=2',
    );
  });

  it('API fora (R5): página de pé com o banner de rede nos resultados', async () => {
    loadPublicAvailabilitySafe.mockResolvedValue(null);
    render(await resolveServerTree(await page()));
    expect(screen.getAllByRole('search')).toHaveLength(2);
    expect(screen.getAllByRole('alert')[0]).toHaveTextContent(
      'Não foi possível carregar os horários livres.',
    );
  });
});
