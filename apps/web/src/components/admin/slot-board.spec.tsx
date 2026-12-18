import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

import { buildBoardView } from '@/lib/admin/board';
import { AURORA, board, DAY, H3, S_CHECKIN, S_H3_FREE } from '@/lib/admin/board.fixtures';
import { MobileBoardSummary, ResourceChips, SlotBoard } from './slot-board';

beforeEach(() => {
  push.mockReset();
});

describe('SlotBoard (AdminSlots.dc.html:76-107)', () => {
  it('cartão "Mapa do dia" com a legenda, o eixo 06–24 e uma trilha por recurso', () => {
    render(<SlotBoard view={buildBoardView(board, { kind: 'none' })} />);
    const map = screen.getByRole('region', { name: 'Mapa do dia' });
    expect(within(map).getByText('Livre')).toBeInTheDocument();
    expect(within(map).getByText('Cancelado')).toBeInTheDocument();
    for (const hour of ['06', '09', '12', '15', '18', '21', '24']) {
      expect(within(map).getByText(hour)).toBeInTheDocument();
    }
    expect(within(map).getByText('Sala VIP Aurora')).toBeInTheDocument();
    expect(within(map).getByText('Hangar 3')).toBeInTheDocument();
    expect(within(map).getAllByRole('button', { name: /^Novo slot em / })).toHaveLength(36);
  });

  it('clicar num bloco abre o slot na URL, sem rolar', () => {
    render(<SlotBoard view={buildBoardView(board, { kind: 'none' })} />);
    const block = screen.getByRole('button', { name: 'Hangar 3, 11:00 às 13:00, check-in feito' });
    expect(block).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(block);
    expect(push).toHaveBeenCalledWith(`/admin/slots?date=${DAY}&slot=${S_CHECKIN}`, {
      scroll: false,
    });
  });

  it('clicar numa hora vazia abre o novo slot com recurso, início e fim (a última até 23:59)', () => {
    render(<SlotBoard view={buildBoardView(board, { kind: 'none' })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Novo slot em Hangar 3 às 15:00' }));
    expect(push).toHaveBeenLastCalledWith(
      `/admin/slots?date=${DAY}&resource=${H3}&start=15:00&end=16:00`,
      { scroll: false },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Novo slot em Sala VIP Aurora às 23:00' }));
    expect(push).toHaveBeenLastCalledWith(
      `/admin/slots?date=${DAY}&resource=${AURORA}&start=23:00&end=23:59`,
      { scroll: false },
    );
  });

  it('o bloco selecionado tem aria-pressed e o anel latão, acima dos vizinhos', () => {
    render(<SlotBoard view={buildBoardView(board, { kind: 'slot', slotId: S_H3_FREE })} />);
    const block = screen.getByRole('button', { name: 'Hangar 3, 14:00 às 16:00, livre' });
    expect(block).toHaveAttribute('aria-pressed', 'true');
    expect(block.className).toContain('shadow-selected-ring');
    expect(block.className).toContain('z-[3]');
    const other = screen.getByRole('button', { name: 'Hangar 3, 11:00 às 13:00, check-in feito' });
    expect(other.className).not.toContain('shadow-selected-ring');
  });

  it('o bloco fica na posição do eixo e o pendente mostra o nº de pedidos', () => {
    render(<SlotBoard view={buildBoardView(board, { kind: 'none' })} />);
    const pending = screen.getByRole('button', {
      name: 'Sala VIP Aurora, 15:00 às 16:00, pendente, 3 pedidos',
    });
    expect(pending).toHaveTextContent('3');
    expect(pending.style.left).toBe(`${(9 / 18) * 100}%`);
    expect(pending.style.width).toBe(`${(1 / 18) * 100}%`);
  });

  it('o nome do recurso em foco fica em destaque', () => {
    render(<SlotBoard view={buildBoardView(board, { kind: 'slot', slotId: S_CHECKIN })} />);
    expect(screen.getByText('Hangar 3').className).toContain('font-semibold');
    expect(screen.getByText('Sala VIP Aurora').className).not.toContain('font-semibold');
  });

  it('novo slot válido: proposta tracejada verde', () => {
    render(
      <SlotBoard
        view={buildBoardView(board, { kind: 'new', resourceId: H3, start: '16:00', end: '18:00' })}
      />,
    );
    const proposal = screen.getByRole('img', { name: 'Novo slot proposto, 16:00 às 18:00' });
    expect(proposal.className).toContain('border-slot-proposed-ok');
    expect(proposal.className).toContain('border-dashed');
  });

  it('novo slot que sobrepõe: proposta vermelha e anel vermelho no slot em conflito', () => {
    render(
      <SlotBoard
        view={buildBoardView(board, { kind: 'new', resourceId: H3, start: '15:00', end: '17:00' })}
      />,
    );
    const proposal = screen.getByRole('img', { name: 'Novo slot proposto, 15:00 às 17:00' });
    expect(proposal.className).toContain('border-slot-proposed-conflict');
    const clash = screen.getByRole('button', { name: 'Hangar 3, 14:00 às 16:00, livre' });
    expect(clash.className).toContain('shadow-slot-conflict');
  });
});

describe('celular (MobileAdminSlots.dc.html:44-64)', () => {
  it('chips de recurso: o em foco pressionado; escolher outro troca o foco na URL', () => {
    render(<ResourceChips chips={buildBoardView(board, { kind: 'none' }).chips} />);
    const group = screen.getByRole('group', { name: 'Recurso' });
    const [aurora, h3] = within(group).getAllByRole('button');
    expect(aurora).toHaveAttribute('aria-pressed', 'true');
    expect(h3).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(h3!);
    expect(push).toHaveBeenCalledWith(`/admin/slots?date=${DAY}&resource=${H3}`, {
      scroll: false,
    });
  });

  it('resumo do recurso em foco: "{nome}, N slots", mini trilha decorativa e legenda', () => {
    const { container } = render(
      <MobileBoardSummary focus={buildBoardView(board, { kind: 'none' }).focus!} />,
    );
    expect(screen.getByRole('heading', { name: 'Sala VIP Aurora, 3 slots' })).toBeInTheDocument();
    const mini = container.querySelector('[data-mini-track]')!;
    expect(mini).toHaveAttribute('aria-hidden', 'true');
    expect(mini.children).toHaveLength(3);
    expect(screen.getByText('Check-in')).toBeInTheDocument();
  });

  it('um slot só: "1 slot"', () => {
    const one = {
      ...board,
      resources: [{ ...board.resources[0]!, slots: board.resources[0]!.slots.slice(0, 1) }],
    };
    render(<MobileBoardSummary focus={buildBoardView(one, { kind: 'none' }).focus!} />);
    expect(screen.getByRole('heading', { name: 'Sala VIP Aurora, 1 slot' })).toBeInTheDocument();
  });
});
