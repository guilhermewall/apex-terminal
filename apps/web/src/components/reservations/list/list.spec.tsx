import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ListRow } from '@/lib/reservations/list-row';
import { ListEmpty } from './list-empty';
import { DesktopPagination, MobilePagination } from './list-pagination';
import { LiveStatus } from './live-status';
import { MobileNewReservation } from './mobile-new-reservation';
import { ReservationCards } from './reservation-cards';
import { ReservationsTable } from './reservations-table';

const vip: ListRow = {
  id: 'r1',
  href: '/reservations/r1',
  code: 'APX-7Q2K',
  start: '09:00',
  end: '10:00',
  resourceName: 'Sala VIP Aurora',
  resourceType: 'VIP_LOUNGE',
  typeLine: 'Sala VIP, até 12',
  passengerName: 'Helena Prado',
  registration: 'PR-HLP',
  people: '5',
  mobileLine: 'Helena Prado, 5 pessoas',
  status: 'COMPLETED',
  linkLabel: 'APX-7Q2K, Sala VIP Aurora às 09:00, Helena Prado',
};
const hangar: ListRow = {
  ...vip,
  id: 'r2',
  href: '/reservations/r2',
  code: 'APX-3M8D',
  resourceName: 'Hangar 3',
  resourceType: 'HANGAR',
  typeLine: 'Hangar, 1 aeronave',
  registration: null,
  people: '—',
  status: 'CHECKED_IN',
  linkLabel: 'APX-3M8D, Hangar 3 às 09:00, Helena Prado',
};

describe('ReservationsTable', () => {
  it('é uma <table> real com o cabeçalho do protótipo', () => {
    render(<ReservationsTable rows={[vip]} />);
    const table = screen.getByRole('table', { name: 'Reservas do dia' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Horário', 'Recurso', 'Passageiro', 'Pessoas', 'Código', 'Status']);
  });

  it('linha: horário, recurso e tipo, passageiro e matrícula, pessoas, código e status', () => {
    render(<ReservationsTable rows={[vip, hangar]} />);
    const [first, second] = screen.getAllByRole('row').slice(1);
    const cells = within(first!).getAllByRole('cell');
    expect(cells[0]).toHaveTextContent('09:00até 10:00');
    expect(cells[1]).toHaveTextContent('Sala VIP AuroraSala VIP, até 12');
    expect(cells[2]).toHaveTextContent('Helena PradoPR-HLP');
    expect(cells[3]).toHaveTextContent('5');
    expect(cells[4]).toHaveTextContent('APX-7Q2K');
    expect(cells[5]).toHaveTextContent('Concluída');
    expect(within(second!).getAllByRole('cell')[3]).toHaveTextContent('—');
    expect(within(second!).getAllByRole('cell')[2]).toHaveTextContent(/^Helena Prado$/);
  });

  it('código em Geist Mono; a linha inteira abre o detalhe por um link com nome acessível', () => {
    render(<ReservationsTable rows={[vip]} />);
    const link = screen.getByRole('link', {
      name: 'APX-7Q2K, Sala VIP Aurora às 09:00, Helena Prado',
    });
    expect(link).toHaveAttribute('href', '/reservations/r1');
    expect(link).toHaveTextContent('APX-7Q2K');
    expect(link.className).toContain('font-mono');
    // O link se estende sobre a linha (::after absoluto sobre o <tr> relativo).
    expect(link.className).toContain('after:absolute');
    expect(link.closest('tr')!.className).toContain('relative');
  });
});

describe('ReservationCards (celular)', () => {
  it('cada cartão é um link para o detalhe com horário, recurso, linha do passageiro e status', () => {
    render(<ReservationCards rows={[vip, hangar]} />);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute('href', '/reservations/r1');
    expect(links[0]).toHaveTextContent('09:00até 10:00');
    expect(links[0]).toHaveTextContent('Sala VIP Aurora');
    expect(links[0]).toHaveTextContent('Helena Prado, 5 pessoas');
    expect(links[0]).toHaveTextContent('Concluída');
  });
});

describe('paginação', () => {
  it('desktop: "Reservas 1 a 10 de 31", página atual marcada, links com os filtros', () => {
    render(
      <DesktopPagination
        state={{ status: 'PENDING', date: '2026-12-17', page: 1 }}
        meta={{ page: 1, pageSize: 10, total: 31, totalPages: 4 }}
      />,
    );
    expect(screen.getByText('Reservas 1 a 10 de 31')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Paginação' });
    expect(within(nav).getByRole('link', { current: 'page' })).toHaveTextContent('1');
    expect(within(nav).getByRole('link', { name: '2' })).toHaveAttribute(
      'href',
      '/reservations?status=PENDING&date=2026-12-17&page=2',
    );
    expect(within(nav).getByRole('link', { name: 'Próxima página' })).toHaveAttribute(
      'href',
      '/reservations?status=PENDING&date=2026-12-17&page=2',
    );
    // Na página 1 não há página anterior: não é link.
    expect(within(nav).queryByRole('link', { name: 'Página anterior' })).not.toBeInTheDocument();
  });

  it('desktop, última página: "Reservas 31 a 31 de 31", sem próxima', () => {
    render(
      <DesktopPagination
        state={{ date: '2026-12-17', page: 4 }}
        meta={{ page: 4, pageSize: 10, total: 31, totalPages: 4 }}
      />,
    );
    expect(screen.getByText('Reservas 31 a 31 de 31')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Página anterior' })).toHaveAttribute(
      'href',
      '/reservations?date=2026-12-17&page=3',
    );
    expect(screen.queryByRole('link', { name: 'Próxima página' })).not.toBeInTheDocument();
  });

  it('uma página só: o total, sem navegação', () => {
    render(
      <DesktopPagination
        state={{ date: '2026-12-17', page: 1 }}
        meta={{ page: 1, pageSize: 10, total: 3, totalPages: 1 }}
      />,
    );
    expect(screen.getByText('Reservas 1 a 3 de 3')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('celular: "Página 1 de 4." e "Próxima página"', () => {
    render(
      <MobilePagination
        state={{ date: '2026-12-17', page: 1 }}
        meta={{ page: 1, pageSize: 10, total: 31, totalPages: 4 }}
      />,
    );
    expect(screen.getByText(/Página 1 de 4\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Próxima página' })).toHaveAttribute(
      'href',
      '/reservations?date=2026-12-17&page=2',
    );
  });
});

describe('estado vazio', () => {
  it('sem filtro de status: diz que o dia não tem reservas', () => {
    render(<ListEmpty state={{ date: '2026-12-17', page: 1 }} />);
    expect(screen.getByText('Nenhuma reserva neste dia.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('com status: nomeia o status e oferece ver todas do mesmo dia', () => {
    render(<ListEmpty state={{ status: 'CANCELLED', date: '2026-12-17', page: 1 }} />);
    expect(
      screen.getByText('Nenhuma reserva com status “Cancelada” neste dia.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver todas deste dia' })).toHaveAttribute(
      'href',
      '/reservations?date=2026-12-17',
    );
  });
});

describe('papéis', () => {
  it('VIEWER não ganha o "Nova reserva" fixo do celular', () => {
    const { container } = render(<MobileNewReservation role="VIEWER" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('AGENT e ADMIN ganham, apontando para /reservations/new', () => {
    for (const role of ['AGENT', 'ADMIN'] as const) {
      const { unmount } = render(<MobileNewReservation role={role} />);
      expect(screen.getByRole('link', { name: 'Nova reserva' })).toHaveAttribute(
        'href',
        '/reservations/new',
      );
      unmount();
    }
  });
});

describe('LiveStatus', () => {
  it('mostra a hora da última atualização em São Paulo', () => {
    render(<LiveStatus at="2026-12-17T17:52:00Z" />);
    expect(screen.getByText('Atualizado às 14:52')).toBeInTheDocument();
  });
});
