import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PanelModel } from '@/lib/admin/panel';
import { Panel } from './panel';
import { PanelSheet } from './panel-sheet';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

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
    },
  ],
};

const NEW: PanelModel = {
  kind: 'new',
  date: '2026-12-17',
  resourceId: 'h3',
  resourceName: 'Hangar 3',
  start: '15:00',
  end: '17:00',
  resources: [{ id: 'h3', name: 'Hangar 3' }],
};

const CLOSE_HREF = '/admin/slots?date=2026-12-17&resource=a';

const renderSheet = (model: PanelModel, open = true) =>
  render(
    <PanelSheet open={open} closeHref={CLOSE_HREF}>
      <Panel model={model} variant="sheet" />
    </PanelSheet>,
  );

beforeEach(() => {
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
    expect(screen.getByLabelText('Recurso')).toHaveValue('Hangar 3');
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeInTheDocument();
  });
});
