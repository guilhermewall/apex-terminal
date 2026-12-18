import { render, screen, within } from '@testing-library/react';
import { cloneElement, isValidElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RESERVATION } from '@/lib/reservations/detail.fixtures';

class NotFoundSignal extends Error {}
class RedirectSignal extends Error {
  constructor(readonly to: string) {
    super(`NEXT_REDIRECT:${to}`);
  }
}
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new NotFoundSignal('NEXT_NOT_FOUND');
  },
  redirect: (to: string) => {
    throw new RedirectSignal(to);
  },
  unstable_rethrow: () => {},
}));
const getReservation = vi.fn();
const getReservationHistory = vi.fn();
vi.mock('@/lib/reservations/detail-data', () => ({
  getReservation: (id: string) => getReservation(id),
  getReservationHistory: (id: string) => getReservationHistory(id),
}));
const requireRole = vi.fn();
vi.mock('@/lib/auth/require-role', () => ({
  requireRole: (...args: unknown[]) => requireRole(...args),
}));
vi.mock('@/lib/auth/current-user', () => ({
  getShellUser: async () => ({ name: 'Marina Alves', role: 'AGENT' }),
}));
vi.mock('@/lib/resources/photo', () => ({
  resolveResourcePhoto: () => ({ src: null, alt: 'Foto de Gate E2', caption: 'Gate E2' }),
}));

vi.mock('./actions', () => ({
  confirmAction: vi.fn(),
  checkInAction: vi.fn(),
  completeAction: vi.fn(),
  cancelAction: vi.fn(),
}));
vi.mock('@/app/(app)/logout-action', () => ({ logoutAction: vi.fn() }));

import ReservationDetailPage, { generateMetadata } from './page';

const params = (id: string) => ({ params: Promise.resolve({ id }) });

/**
 * O jsdom não renderiza Server Components async: resolve na árvore os componentes `async` (as
 * composições do Detalhe) antes do render. Client Components ficam como estão.
 */
async function resolveServerTree(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolveServerTree));
  if (!isValidElement<{ children?: ReactNode }>(node)) return node;
  const { type, props } = node;
  if (typeof type === 'function' && type.constructor.name === 'AsyncFunction') {
    return resolveServerTree(await (type as (p: unknown) => Promise<ReactNode>)(props));
  }
  if (props.children === undefined) return node;
  const children = await resolveServerTree(props.children);
  // Filhos como argumentos (não um array), como o JSX faria: sem aviso de key.
  return cloneElement(node, {}, ...(Array.isArray(children) ? children : [children]));
}

const renderPage = async (id: string) =>
  render(await resolveServerTree(await ReservationDetailPage(params(id))));

beforeEach(() => {
  getReservation.mockReset();
  getReservationHistory.mockReset().mockResolvedValue([]);
  requireRole.mockReset().mockResolvedValue({ userId: 'u', role: 'AGENT', accessToken: 'at' });
});

describe('ReservationDetailPage', () => {
  it('qualquer papel autenticado; volta ao detalhe depois do login', async () => {
    getReservation.mockResolvedValue({ kind: 'ok', reservation: RESERVATION });
    await ReservationDetailPage(params(RESERVATION.id));
    expect(requireRole).toHaveBeenCalledWith(
      ['ADMIN', 'AGENT', 'VIEWER'],
      `/reservations/${RESERVATION.id}`,
    );
  });

  it('404 da API (ou id inválido): notFound()', async () => {
    getReservation.mockResolvedValue({ kind: 'not-found' });
    await expect(ReservationDetailPage(params('nao-existe'))).rejects.toBeInstanceOf(
      NotFoundSignal,
    );
  });

  it('token recusado: login "expirado" voltando ao detalhe', async () => {
    getReservation.mockResolvedValue({ kind: 'unauthenticated' });
    await expect(ReservationDetailPage(params(RESERVATION.id))).rejects.toMatchObject({
      to: `/login?reason=expired&next=${encodeURIComponent(`/reservations/${RESERVATION.id}`)}`,
    });
  });

  it('título da aba com o código', async () => {
    getReservation.mockResolvedValue({ kind: 'ok', reservation: RESERVATION });
    expect(await generateMetadata(params(RESERVATION.id))).toEqual({
      title: 'Reserva APX-9F1A',
    });
    getReservation.mockResolvedValue({ kind: 'not-found' });
    expect(await generateMetadata(params('x'))).toEqual({ title: 'Reserva não encontrada' });
  });

  it('VIEWER: sem botões de ação, com a nota de leitura (desktop e celular)', async () => {
    requireRole.mockResolvedValue({ userId: 'u', role: 'VIEWER', accessToken: 'at' });
    getReservation.mockResolvedValue({ kind: 'ok', reservation: RESERVATION });
    await renderPage(RESERVATION.id);
    expect(
      screen.queryByRole('button', { name: /Confirmar|Cancelar|check-in|Concluir/ }),
    ).toBeNull();
    expect(
      screen.getAllByText(
        'Seu acesso é de leitura. Para confirmar, fazer check-in ou cancelar, fale com um agente do terminal.',
      ),
    ).toHaveLength(2);
  });

  it('AGENT: cartão, passageiro, histórico e ações da política', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-17T12:00:00.000Z'));
    getReservation.mockResolvedValue({ kind: 'ok', reservation: RESERVATION });
    getReservationHistory.mockResolvedValue([
      {
        id: 'h-1',
        fromStatus: null,
        toStatus: 'PENDING',
        actor: { id: 'u-ma', name: 'Marina Alves' },
        actorKind: 'USER',
        reason: null,
        occurredAt: '2026-12-16T21:02:00.000Z',
      },
    ]);
    await renderPage(RESERVATION.id);
    vi.useRealTimers();
    const [card] = screen.getAllByRole('region', { name: 'Cartão da reserva' });
    expect(within(card!).getByRole('heading', { level: 1, name: 'Gate E2' })).toBeInTheDocument();
    expect(card).toHaveTextContent('14:30');
    expect(card).toHaveTextContent('APX-9F1A');
    expect(screen.getAllByText('***.456.789-**')).toHaveLength(2);
    expect(screen.getAllByText('Marina Alves, 16 dez às 18:02')).toHaveLength(2);
    // Duas composições no DOM (o CSS mostra uma): desktop e rodapé do celular.
    const confirm = screen.getAllByRole('button', { name: 'Confirmar reserva' });
    expect(confirm).toHaveLength(2);
    for (const button of confirm) expect(button).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Cancelar reserva' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Fazer check-in' })).toBeNull();
  });
});
