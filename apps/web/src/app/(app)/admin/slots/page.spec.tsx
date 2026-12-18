import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AURORA, board, H3, S_H3_FREE, S_PENDING } from '@/lib/admin/board.fixtures';
import type { PanelModel } from '@/lib/admin/panel';
import { resolveServerTree } from '../../../../../test/resolve-server-tree';

class RedirectSignal extends Error {
  constructor(readonly to: string) {
    super(`NEXT_REDIRECT:${to}`);
  }
}
const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new RedirectSignal(to);
  },
  useRouter: () => ({ push, replace }),
}));
const loadSlotBoard = vi.fn();
vi.mock('@/lib/admin/board-data', () => ({
  loadSlotBoard: (...args: unknown[]) => loadSlotBoard(...args),
}));
const loadPanel = vi.fn();
vi.mock('@/lib/admin/panel-data', () => ({
  loadPanel: (...args: unknown[]) => loadPanel(...args),
}));
const requireRole = vi.fn();
vi.mock('@/lib/auth/require-role', () => ({
  requireRole: (...args: unknown[]) => requireRole(...args),
}));
vi.mock('@/lib/auth/current-user', () => ({
  getShellUser: async () => ({ name: 'Paulo Reis', role: 'ADMIN' }),
}));

import AdminSlotsPage from './page';

type Params = Record<string, string>;
const call = (params: Params = {}) => AdminSlotsPage({ searchParams: Promise.resolve(params) });
const renderPage = async (params: Params = {}) =>
  render(await resolveServerTree(await call(params)));

const NEW_PANEL: PanelModel = {
  kind: 'new',
  date: '2026-12-17',
  resourceId: AURORA,
  resourceName: 'Sala VIP Aurora',
  start: '16:00',
  end: '17:00',
  resources: [{ id: AURORA, name: 'Sala VIP Aurora' }],
};
const PENDING_PANEL: PanelModel = {
  kind: 'pending',
  slotId: S_PENDING,
  header: {
    label: 'Pendente',
    tone: 'pending',
    resourceName: 'Sala VIP Aurora',
    start: '15:00',
    end: '16:00',
    newSlotHref: `/admin/slots?date=2026-12-17&resource=${AURORA}&start=16:00&end=17:00`,
  },
  title: '1 pedido para este horário',
  requests: [
    {
      id: 'q1',
      name: 'Otávio Mendes',
      pax: '4 pessoas',
      code: 'APX-5K1M',
      requestedAt: '16 dez, 18:02',
    },
  ],
};

const ok = (b = board) => ({ kind: 'ok', board: b, fetchedAt: '2026-12-17T17:52:00.000Z' });

beforeEach(() => {
  // 17/12/2026 14:52 em São Paulo
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-17T17:52:00Z'));
  loadSlotBoard.mockReset().mockResolvedValue(ok());
  loadPanel.mockReset().mockResolvedValue(NEW_PANEL);
  requireRole.mockReset().mockResolvedValue({ userId: 'u', role: 'ADMIN', accessToken: 'at' });
  push.mockReset();
  replace.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('AdminSlotsPage', () => {
  it('só ADMIN; volta para /admin/slots depois do login', async () => {
    await call();
    expect(requireRole).toHaveBeenCalledWith(['ADMIN'], '/admin/slots');
  });

  it('busca o board do dia pedido com o token da sessão', async () => {
    await call({ date: '2026-12-18' });
    expect(loadSlotBoard).toHaveBeenCalledWith('2026-12-18', 'at');
  });

  it('faixa e cabeçalhos com os textos do protótipo (desktop e celular)', async () => {
    await renderPage();
    expect(
      screen.getByText(
        'Clique num horário vazio para abrir um slot, ou num slot para ver pedidos e reservas.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Slots de quinta, 17 dez' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Slots' })).toBeInTheDocument();
    expect(screen.getByText('Qui, 17 dez. Toque num slot para agir.')).toBeInTheDocument();
    expect(screen.getByText('Paulo Reis, admin')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reservas' })).toHaveAttribute('href', '/reservations');
    expect(screen.getByRole('region', { name: 'Mapa do dia' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Detalhes da seleção' })).toBeInTheDocument();
  });

  it.each<[string, Params]>([
    ['date=abc', { date: 'abc' }],
    ['slot que não é UUID', { slot: 's3' }],
    ['start depois de end', { resource: H3, start: '17:00', end: '15:00' }],
    ['resource que não é UUID', { resource: 'h3', start: '10:00', end: '11:00' }],
    ['tudo inválido junto', { date: '2026-02-30', slot: 'x', start: '99:99', end: '' }],
  ])(
    'searchParams inválidos (%s) caem no padrão: hoje, sem seleção, sem 500',
    async (_, params) => {
      await renderPage(params);
      expect(loadSlotBoard).toHaveBeenCalledWith('2026-12-17', 'at');
      expect(screen.getByRole('region', { name: 'Mapa do dia' })).toBeInTheDocument();
      expect(screen.queryByRole('img', { name: /^Novo slot proposto/ })).toBeNull();
      for (const block of screen.queryAllByRole('button', { pressed: true })) {
        // só os chips do celular ficam pressionados (o recurso em foco), nunca um bloco
        expect(block.closest('[aria-label="Recurso"]')).not.toBeNull();
      }
    },
  );

  it('slot que não está no board do dia (outro dia, removido): nenhum bloco selecionado', async () => {
    await renderPage({ slot: '11111111-2222-4333-8444-555555555555' });
    expect(
      screen.getByRole('table', { name: 'Slots de Sala VIP Aurora em 17 dez' }),
    ).toBeInTheDocument();
    expect(
      screen
        .queryAllByRole('button', { pressed: true })
        .filter((b) => !b.closest('[aria-label="Recurso"]')),
    ).toEqual([]);
  });

  it('recurso que não está no board: sem proposta, foco no primeiro recurso', async () => {
    await renderPage({
      resource: '11111111-2222-4333-8444-555555555555',
      start: '10:00',
      end: '11:00',
    });
    expect(screen.queryByRole('img', { name: /^Novo slot proposto/ })).toBeNull();
    expect(
      screen.getByRole('table', { name: 'Slots de Sala VIP Aurora em 17 dez' }),
    ).toBeInTheDocument();
  });

  it('slot selecionado: bloco pressionado e a lista do recurso dele', async () => {
    await renderPage({ slot: S_H3_FREE });
    const map = screen.getByRole('region', { name: 'Mapa do dia' });
    expect(
      within(map).getByRole('button', { name: 'Hangar 3, 14:00 às 16:00, livre' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('table', { name: 'Slots de Hangar 3 em 17 dez' })).toBeInTheDocument();
  });

  it('novo slot na URL: proposta no mapa', async () => {
    await renderPage({ resource: AURORA, start: '10:00', end: '11:00' });
    expect(
      screen.getByRole('img', { name: 'Novo slot proposto, 10:00 às 11:00' }),
    ).toBeInTheDocument();
  });

  it('token recusado: login "expirado" voltando para o mesmo mapa', async () => {
    loadSlotBoard.mockResolvedValue({ kind: 'unauthenticated' });
    await expect(call({ date: '2026-12-18' })).rejects.toMatchObject({
      to: `/login?reason=expired&next=${encodeURIComponent('/admin/slots?date=2026-12-18')}`,
    });
  });

  it('papel recusado pela API: 403', async () => {
    loadSlotBoard.mockResolvedValue({ kind: 'forbidden' });
    await expect(call()).rejects.toMatchObject({ to: '/forbidden?from=%2Fadmin%2Fslots' });
  });

  it('data recusada pela API: volta para o padrão; se o padrão também falha, é erro', async () => {
    loadSlotBoard.mockResolvedValue({ kind: 'invalid' });
    await expect(call({ date: '2026-12-18' })).rejects.toMatchObject({ to: '/admin/slots' });
    await expect(call()).rejects.toThrow('A API recusou o dia padrão do mapa de slots.');
  });

  it('API fora do ar: erro (a tela de erro do shell, com "Tentar novamente")', async () => {
    loadSlotBoard.mockResolvedValue({ kind: 'network' });
    await expect(call()).rejects.toThrow('Não foi possível carregar o mapa de slots.');
  });

  describe('painel contextual', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('carrega o painel da seleção reconciliada, com o token e o recurso em foco', async () => {
      await call({ slot: S_PENDING, resource: H3 });
      expect(loadPanel).toHaveBeenCalledWith(
        { kind: 'slot', slotId: S_PENDING },
        board,
        { accessToken: 'at' },
        { focusResourceId: H3, now: new Date('2026-12-17T17:52:00Z') },
      );
    });

    it('slot de fora do board: o painel recebe "nenhuma" seleção', async () => {
      await call({ slot: '11111111-2222-4333-8444-555555555555' });
      expect(loadPanel.mock.calls[0]![0]).toEqual({ kind: 'none' });
    });

    it('desktop: o painel entra no <aside> "Detalhes da seleção"', async () => {
      loadPanel.mockResolvedValue(PENDING_PANEL);
      await renderPage({ slot: S_PENDING });
      const aside = screen.getByRole('complementary', { name: 'Detalhes da seleção' });
      // o foco no título anuncia o painel (R10); a região viva leria o painel inteiro de novo
      expect(aside).not.toHaveAttribute('aria-live');
      expect(
        within(aside).getByRole('heading', { level: 2, name: 'Sala VIP Aurora' }),
      ).toHaveAttribute('tabindex', '-1');
      expect(
        within(aside).getByRole('heading', { level: 3, name: '1 pedido para este horário' }),
      ).toBeInTheDocument();
    });

    it('sem seleção, o desktop mostra o novo slot (como o protótipo); o celular, nada aberto', async () => {
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width') }));
      await renderPage();
      const aside = screen.getByRole('complementary', { name: 'Detalhes da seleção' });
      expect(
        within(aside).getByRole('heading', { level: 2, name: 'Novo slot' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('celular com seleção: a folha abre; fechar volta ao dia com o mesmo recurso em foco', async () => {
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width') }));
      loadPanel.mockResolvedValue(PENDING_PANEL);
      await renderPage({ slot: S_PENDING });
      const dialog = screen.getByRole('dialog', { name: 'Sala VIP Aurora' });
      within(dialog).getByRole('button', { name: 'Fechar' }).click();
      expect(push).toHaveBeenCalledWith(`/admin/slots?date=2026-12-17&resource=${AURORA}`, {
        scroll: false,
      });
    });

    it('token recusado ao ler o painel: login "expirado" voltando para a mesma seleção', async () => {
      loadPanel.mockResolvedValue({ kind: 'unauthenticated' });
      await expect(call({ slot: S_PENDING })).rejects.toMatchObject({
        to: `/login?reason=expired&next=${encodeURIComponent(`/admin/slots?date=2026-12-17&slot=${S_PENDING}`)}`,
      });
    });
  });
});
