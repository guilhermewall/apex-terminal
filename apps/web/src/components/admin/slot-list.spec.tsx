import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

import { buildBoardView } from '@/lib/admin/board';
import { board, DAY, S_FREE, S_PENDING } from '@/lib/admin/board.fixtures';
import { MobileSlotList, SlotList } from './slot-list';

beforeEach(() => {
  push.mockReset();
});

describe('SlotList, desktop (AdminSlots.dc.html:108-123)', () => {
  it('título com o recurso em foco e o dia; colunas Início, Fim, Situação e Ações', () => {
    const view = buildBoardView(board, { kind: 'none' });
    render(<SlotList focus={view.focus!} dayShort={view.dayShort} />);
    const table = screen.getByRole('table', { name: 'Slots de Sala VIP Aurora em 17 dez' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Início', 'Fim', 'Situação', 'Ações']);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(
      rows.map((r) =>
        within(r)
          .getAllByRole('cell')
          .slice(0, 3)
          .map((c) => c.textContent),
      ),
    ).toEqual([
      ['09:00', '10:00', 'Concluída'],
      ['13:00', '14:00', 'Livre'],
      ['15:00', '16:00', 'Pendente, 3 pedidos'],
    ]);
  });

  it('"Ver" abre o slot na URL; a linha selecionada ganha o fundo #F9F5EC', () => {
    const view = buildBoardView(board, { kind: 'slot', slotId: S_FREE });
    render(<SlotList focus={view.focus!} dayShort={view.dayShort} />);
    const ver = screen.getByRole('button', { name: 'Ver slot das 15:00 às 16:00' });
    expect(ver).toHaveTextContent('Ver');
    fireEvent.click(ver);
    expect(push).toHaveBeenCalledWith(`/admin/slots?date=${DAY}&slot=${S_PENDING}`, {
      scroll: false,
    });
    const selected = screen
      .getByRole('button', { name: 'Ver slot das 13:00 às 14:00' })
      .closest('tr')!;
    expect(selected.className).toContain('bg-surface-selected');
    expect(ver.closest('tr')!.className).not.toContain('bg-surface-selected');
  });

  it('recurso sem slots no dia: uma linha dizendo isso (o mapa ao lado mostra os outros)', () => {
    const empty = { ...board, resources: [{ ...board.resources[0]!, slots: [] }] };
    const view = buildBoardView(empty, { kind: 'none' });
    render(<SlotList focus={view.focus!} dayShort={view.dayShort} />);
    expect(screen.getByText('Nenhum slot neste recurso.')).toBeInTheDocument();
  });
});

describe('MobileSlotList (MobileAdminSlots.dc.html:65-74)', () => {
  it('um cartão por slot: horário, subtítulo e selo; tocar abre o slot', () => {
    const view = buildBoardView(board, { kind: 'none' });
    render(<MobileSlotList focus={view.focus!} />);
    const card = screen.getByRole('button', {
      name: 'Sala VIP Aurora, 15:00 às 16:00, pendente, 3 pedidos',
    });
    expect(card).toHaveAttribute('aria-haspopup', 'dialog');
    expect(card).toHaveTextContent('15:00');
    expect(card).toHaveTextContent('16:00');
    expect(card).toHaveTextContent('3 pedidos disputando');
    expect(card).toHaveTextContent('Pendente');
    fireEvent.click(card);
    expect(push).toHaveBeenCalledWith(`/admin/slots?date=${DAY}&slot=${S_PENDING}`, {
      scroll: false,
    });
    expect(
      screen.getByRole('button', { name: 'Sala VIP Aurora, 13:00 às 14:00, livre' }),
    ).toHaveTextContent('Sem pedidos');
  });

  it('o cartão selecionado ganha o anel latão', () => {
    const view = buildBoardView(board, { kind: 'slot', slotId: S_FREE });
    render(<MobileSlotList focus={view.focus!} />);
    const card = screen.getByRole('button', { name: 'Sala VIP Aurora, 13:00 às 14:00, livre' });
    expect(card.className).toContain('border-brass');
  });
});
