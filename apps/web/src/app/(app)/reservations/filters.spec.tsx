import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const replace = vi.fn();
let search = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => '/reservations',
  useSearchParams: () => search,
}));

import { DayPicker, ReservationsFilters, WeekStrip } from './filters';

const counts = { ALL: 8, PENDING: 3, CONFIRMED: 2, CHECKED_IN: 1, COMPLETED: 1, CANCELLED: 1 };

beforeEach(() => {
  replace.mockReset();
  search = new URLSearchParams();
});

describe('ReservationsFilters', () => {
  it('abas do protótipo, na ordem, com a contagem do dia; a atual fica pressionada', () => {
    render(<ReservationsFilters variant="band" counts={counts} />);
    const group = screen.getByRole('group', { name: 'Filtrar por status' });
    const tabs = within(group).getAllByRole('button');
    expect(tabs.map((t) => t.textContent)).toEqual([
      'Todas8',
      'Pendente3',
      'Confirmada2',
      'Check-in feito1',
      'Concluída1',
      'Cancelada1',
    ]);
    expect(tabs[0]).toHaveAttribute('aria-pressed', 'true');
    expect(tabs[1]).toHaveAttribute('aria-pressed', 'false');
  });

  it('a aba pressionada vem da URL', () => {
    render(<ReservationsFilters variant="band" counts={counts} status="CONFIRMED" />);
    expect(screen.getByRole('button', { name: /Confirmada/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: /Todas/ })).toHaveAttribute('aria-pressed', 'false');
  });

  it('trocar o status atualiza a URL e volta para page=1', async () => {
    search = new URLSearchParams('date=2026-12-20&page=3');
    render(<ReservationsFilters variant="band" counts={counts} />);
    await userEvent.click(screen.getByRole('button', { name: /Pendente/ }));
    expect(replace).toHaveBeenCalledWith('/reservations?date=2026-12-20&status=PENDING', {
      scroll: false,
    });
  });

  it('"Todas" limpa o status: o parâmetro sai da URL', async () => {
    search = new URLSearchParams('status=PENDING&page=2');
    render(<ReservationsFilters variant="mobile" counts={counts} status="PENDING" />);
    await userEvent.click(screen.getByRole('button', { name: /Todas/ }));
    expect(replace).toHaveBeenCalledWith('/reservations', { scroll: false });
  });

  it('sem contagens (falha antes do primeiro carregamento): abas sem número', () => {
    render(<ReservationsFilters variant="band" />);
    expect(screen.getByRole('button', { name: 'Todas' })).toBeInTheDocument();
  });
});

describe('DayPicker', () => {
  it('dia anterior e próximo são links; a data escolhida vai para a URL', () => {
    search = new URLSearchParams('status=PENDING&page=2');
    render(
      <DayPicker
        date="2026-12-17"
        prevHref="/reservations?date=2026-12-16"
        nextHref="/reservations?date=2026-12-18"
      />,
    );
    expect(screen.getByRole('link', { name: 'Dia anterior' })).toHaveAttribute(
      'href',
      '/reservations?date=2026-12-16',
    );
    expect(screen.getByRole('link', { name: 'Próximo dia' })).toHaveAttribute(
      'href',
      '/reservations?date=2026-12-18',
    );
    const input = screen.getByLabelText('Data');
    expect(input).toHaveValue('2026-12-17');
    fireEvent.change(input, { target: { value: '2026-12-24' } });
    expect(replace).toHaveBeenCalledWith('/reservations?status=PENDING&date=2026-12-24', {
      scroll: false,
    });
  });

  it('limpar o campo remove a data (volta para hoje)', () => {
    search = new URLSearchParams('date=2026-12-24');
    render(<DayPicker date="2026-12-24" prevHref="/a" nextHref="/b" />);
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '' } });
    expect(replace).toHaveBeenCalledWith('/reservations', { scroll: false });
  });
  it('digitar no campo não navega a cada tecla; Enter confirma a data completa', () => {
    render(<DayPicker date="2026-12-24" prevHref="/a" nextHref="/b" />);
    const input = screen.getByLabelText('Data');
    // Editar o dia pelo teclado: depois do "2" o navegador já entrega uma data válida (02/12),
    // que não é a que a pessoa quer.
    fireEvent.keyDown(input, { key: '2' });
    fireEvent.change(input, { target: { value: '2026-12-02' } });
    expect(replace).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: '8' });
    fireEvent.change(input, { target: { value: '2026-12-28' } });
    expect(replace).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith('/reservations?date=2026-12-28', { scroll: false });
  });

  it('depois de digitar, sair do campo confirma; campo vazio volta para o dia atual sem navegar', () => {
    render(<DayPicker date="2026-12-24" prevHref="/a" nextHref="/b" />);
    const input = screen.getByLabelText('Data');
    fireEvent.keyDown(input, { key: '3' });
    fireEvent.change(input, { target: { value: '2026-12-30' } });
    fireEvent.blur(input);
    expect(replace).toHaveBeenCalledWith('/reservations?date=2026-12-30', { scroll: false });

    replace.mockReset();
    fireEvent.keyDown(input, { key: 'Backspace' });
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(replace).not.toHaveBeenCalled();
    expect(input).toHaveValue('2026-12-24');
  });

  it('data fora de um intervalo plausível não navega', () => {
    render(<DayPicker date="2026-12-24" prevHref="/a" nextHref="/b" />);
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '0002-12-24' } });
    expect(replace).not.toHaveBeenCalled();
  });
});

describe('WeekStrip', () => {
  const days = [
    { date: '2026-12-14', weekday: 'seg', day: '14', aria: 'seg, 14 de dezembro' },
    { date: '2026-12-15', weekday: 'ter', day: '15', aria: 'ter, 15 de dezembro' },
  ];

  it('um botão por dia com o rótulo completo; o escolhido fica pressionado', () => {
    render(<WeekStrip days={days} selected="2026-12-15" />);
    const group = screen.getByRole('group', { name: 'Escolher dia' });
    expect(within(group).getByRole('button', { name: 'ter, 15 de dezembro' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(group).getByRole('button', { name: 'seg, 14 de dezembro' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('tocar num dia grava a data e volta para a página 1', async () => {
    search = new URLSearchParams('status=CANCELLED&page=4');
    render(<WeekStrip days={days} selected="2026-12-15" />);
    await userEvent.click(screen.getByRole('button', { name: 'seg, 14 de dezembro' }));
    expect(replace).toHaveBeenCalledWith('/reservations?status=CANCELLED&date=2026-12-14', {
      scroll: false,
    });
  });
});
