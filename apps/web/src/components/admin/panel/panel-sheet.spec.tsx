import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toProposalBoard } from '@/lib/admin/board';
import { board, H3 } from '@/lib/admin/board.fixtures';
import type { PanelModel } from '@/lib/admin/panel';
import { Panel } from './panel';
import { PanelSheet } from './panel-sheet';
import { clearPanelMutation, markPanelMutation } from './panel-focus';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));
vi.mock('@/app/(app)/admin/slots/actions', () => ({
  createSlotAction: vi.fn(),
  removeSlotAction: vi.fn(),
  confirmRequestAction: vi.fn(),
  checkInAction: vi.fn(),
  completeAction: vi.fn(),
}));

/** `matchMedia` do jsdom não existe: o celular é quem responde à consulta de largura máxima. */
function viewport(mobile: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('max-width') ? mobile : !mobile,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

const PENDING: PanelModel = {
  kind: 'pending',
  slotId: 's3',
  date: '2026-12-17',
  header: {
    label: 'Pendente',
    tone: 'pending',
    resourceName: 'Sala VIP Aurora',
    start: '15:00',
    end: '16:00',
    newSlotHref: '/admin/slots?date=2026-12-17&resource=a&start=16:00&end=17:00',
  },
  title: '1 pedido para este horário',
  requests: [
    {
      id: 'q1',
      name: 'Otávio Mendes',
      pax: '4 pessoas',
      code: 'APX-5K1M',
      requestedAt: '16 dez, 18:02',
      expired: false,
    },
  ],
  note: 'Cada slot aceita uma reserva confirmada: confirmar um pedido recusa os outros por conflito.',
};

const NEW: PanelModel = {
  kind: 'new',
  date: '2026-12-17',
  resourceId: H3,
  resourceName: 'Hangar 3',
  start: '16:00',
  end: '17:00',
  resources: [{ id: H3, name: 'Hangar 3' }],
  board: toProposalBoard(board),
  now: null,
};

const CLOSE_HREF = '/admin/slots?date=2026-12-17&resource=a';
const STATE_HREF = '/admin/slots?date=2026-12-17&resource=a&start=17:00&end=16:00';

const renderSheet = (model: PanelModel, open = true) =>
  render(
    <PanelSheet open={open} closeHref={CLOSE_HREF} stateHref={STATE_HREF}>
      <Panel model={model} variant="sheet" />
    </PanelSheet>,
  );

beforeEach(() => {
  clearPanelMutation();
  push.mockReset();
  viewport(true);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('PanelSheet (celular)', () => {
  it('abre quando há seleção, como diálogo nomeado pelo recurso, com o foco dentro', () => {
    renderSheet(PENDING);
    const dialog = screen.getByRole('dialog', { name: 'Sala VIP Aurora' });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    expect(screen.getByRole('heading', { level: 2, name: 'Sala VIP Aurora' })).toHaveAttribute(
      'id',
      'sheet-heading',
    );
    // A folha não tem o "Novo slot" do cabeçalho do desktop; tem o fechar.
    expect(screen.queryByRole('button', { name: 'Novo slot' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeInTheDocument();
  });

  it('pendente na folha: só as pessoas na linha do pedido (MobileAdminSlots.dc.html:134)', () => {
    renderSheet(PENDING);
    expect(screen.getByText('4 pessoas')).toBeInTheDocument();
    expect(screen.queryByText(/pedido em/)).toBeNull();
  });

  it('sem seleção: nada aberto', () => {
    renderSheet(PENDING, false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('no desktop nunca abre (o painel está no card ao lado do mapa)', () => {
    viewport(false);
    renderSheet(PENDING);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('fechar pelo botão: fecha e faz push para o dia sem seleção', async () => {
    const user = userEvent.setup();
    renderSheet(PENDING);
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(push).toHaveBeenCalledWith(CLOSE_HREF, { scroll: false });
  });

  it('Esc fecha e faz push para o dia sem seleção', async () => {
    const user = userEvent.setup();
    renderSheet(PENDING);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith(CLOSE_HREF, { scroll: false });
  });

  it('toque no véu (fora da folha) fecha e faz push para o dia sem seleção', async () => {
    const user = userEvent.setup();
    renderSheet(PENDING);
    const dialog = screen.getByRole('dialog');
    const veil = dialog.parentElement!;
    expect(veil).not.toBe(dialog);
    await user.pointer({ keys: '[MouseLeft]', target: veil });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith(CLOSE_HREF, { scroll: false });
  });

  it('novo slot na folha: "Novo slot" é o nome do diálogo, sem a frase do desktop', () => {
    renderSheet(NEW);
    expect(screen.getByRole('dialog', { name: 'Novo slot' })).toBeInTheDocument();
    expect(screen.queryByText('Recurso e horário vêm do ponto clicado no mapa.')).toBeNull();
    expect(screen.getByLabelText('Recurso')).toHaveDisplayValue('Hangar 3');
    expect(screen.getByLabelText('Recurso')).toHaveAttribute('id', 'sheet-ns-r');
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeInTheDocument();
  });

  it('aviso na tela sem mutação agora (ex.: reabriu a mesma URL): o foco não pula para ele', () => {
    renderSheet({ ...NEW, notice: 'Slot das 14:00 às 16:00 removido do Hangar 3.' });
    expect(screen.getByRole('status')).not.toHaveFocus();
  });

  it('depois de remover: a folha abre com o foco na nota verde (raio 12)', () => {
    markPanelMutation();
    renderSheet({ ...NEW, notice: 'Slot das 14:00 às 16:00 removido do Hangar 3.' });
    const note = screen.getByRole('status');
    expect(note).toHaveAttribute('id', 'sheet-panel-notice');
    expect(note).toHaveClass('rounded-input-mobile');
    expect(note).toHaveFocus();
  });

  it('erro do formulário ao abrir, sem mutação (ex.: trocou o recurso): o foco não pula para ele', () => {
    renderSheet({ ...NEW, start: '17:00', end: '16:00' });
    expect(document.getElementById('sheet-ns-err')).toBeInTheDocument();
    expect(document.getElementById('sheet-ns-err')).not.toHaveFocus();
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement);
  });

  it('logo depois de uma mutação: a folha abre com o foco no erro do formulário', () => {
    markPanelMutation();
    renderSheet({ ...NEW, start: '17:00', end: '16:00' });
    expect(document.getElementById('sheet-ns-err')).toHaveFocus();
  });

  it('logo depois de criar (sem banner nem aviso): o foco vai para o título da folha, como no desktop', () => {
    markPanelMutation();
    renderSheet(PENDING);
    expect(screen.getByRole('heading', { level: 2, name: 'Sala VIP Aurora' })).toHaveFocus();
  });

  it('sem mutação (clique no mapa): o foco padrão do diálogo, não o título', () => {
    renderSheet(PENDING);
    expect(screen.getByRole('heading', { level: 2, name: 'Sala VIP Aurora' })).not.toHaveFocus();
  });
});
