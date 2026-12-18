import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/reservations' }));

import { ErrorTicket } from './error-ticket';

const back = { kind: 'link', label: 'Voltar às reservas', href: '/reservations' } as const;

const iconWrap = () => {
  const card = screen.getByRole('alert');
  return card.querySelector('[data-error-icon]') as HTMLElement;
};

describe('ErrorTicket', () => {
  it('404: código, título, texto e ícone #EAF0FA / #0A2A5E', () => {
    render(<ErrorTicket kind="404" requested="APX-ZZ99" actions={[back]} />);
    const card = screen.getByRole('alert');
    expect(within(card).getByRole('heading', { level: 1 })).toHaveTextContent(
      'Reserva não encontrada',
    );
    expect(card).toHaveAccessibleName('Reserva não encontrada');
    expect(card).toHaveTextContent('Não existe reserva com esse código');
    expect(within(card).getByText('404')).toBeInTheDocument();
    expect(within(card).getByText('Procurado')).toBeInTheDocument();
    expect(within(card).getByText('APX-ZZ99')).toHaveClass('font-mono');
    expect(iconWrap()).toHaveClass('bg-tint', 'text-navy');
  });

  it('403: ícone #FFF3DC / #7A4F00 e "Ação pedida"', () => {
    render(<ErrorTicket kind="403" requested="Nova reserva" actions={[back]} />);
    const card = screen.getByRole('alert');
    expect(card).toHaveAccessibleName('Sem permissão para esta ação');
    expect(card).toHaveTextContent('Seu acesso é de leitura.');
    expect(within(card).getByText('403')).toBeInTheDocument();
    expect(within(card).getByText('Ação pedida')).toBeInTheDocument();
    expect(iconWrap()).toHaveClass('bg-status-pending-bg', 'text-status-pending-fg');
  });

  it('rede: 503, ícone #FDECEA / #9E2B24 e "Pedido"', () => {
    render(<ErrorTicket kind="network" requested="GET /reservations" actions={[back]} />);
    const card = screen.getByRole('alert');
    expect(card).toHaveAccessibleName('Não foi possível falar com o servidor');
    expect(card).toHaveTextContent(
      'A API não respondeu. Nada foi alterado nas suas reservas. Tente de novo em alguns segundos.',
    );
    expect(within(card).getByText('503')).toBeInTheDocument();
    expect(within(card).getByText('Pedido')).toBeInTheDocument();
    expect(iconWrap()).toHaveClass('bg-status-cancelled-bg', 'text-status-cancelled-fg');
  });

  it('título e texto podem ser trocados (404 de uma página qualquer)', () => {
    render(
      <ErrorTicket kind="404" title="Página não encontrada" body="Outro texto." actions={[back]} />,
    );
    expect(screen.getByRole('alert')).toHaveAccessibleName('Página não encontrada');
    expect(screen.getByRole('alert')).toHaveTextContent('Outro texto.');
  });

  it('sem o que foi pedido, o canhoto mostra só o código', () => {
    render(<ErrorTicket kind="404" actions={[back]} />);
    expect(screen.queryByText('Procurado')).toBeNull();
    expect(screen.getByText('404')).toBeInTheDocument();
  });

  it('ações: link e botão de tentar de novo, nas versões desktop (no cartão) e celular (no pé)', () => {
    const onRetry = vi.fn();
    render(
      <ErrorTicket
        kind="network"
        actions={[{ kind: 'retry', label: 'Tentar novamente', onRetry }, back]}
      />,
    );
    const links = screen.getAllByRole('link', { name: 'Voltar às reservas', hidden: true });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute('href', '/reservations');
    expect(screen.getAllByRole('button', { name: 'Tentar novamente', hidden: true })).toHaveLength(
      2,
    );
  });

  it('volta para "Reservas" no topo', () => {
    render(<ErrorTicket kind="404" actions={[back]} />);
    expect(screen.getByRole('link', { name: 'Reservas' })).toHaveAttribute('href', '/reservations');
  });

  it('troca de orientação nos 744px do próprio cartão (480 + 264 do protótipo), não nos 600', () => {
    render(<ErrorTicket kind="404" requested="APX-ZZ99" actions={[back]} />);
    const card = screen.getByRole('alert');
    const all = [card, ...card.querySelectorAll('*')].flatMap((el) => [...el.classList]);
    expect(all.some((c) => c.includes('@min-[600px]') || c.includes('@max-[600px]'))).toBe(false);
    const head = card.querySelector('[data-ticket-half="head"]') as HTMLElement;
    const stub = card.querySelector('[data-ticket-half="stub"]') as HTMLElement;
    expect(head.parentElement!.classList).toContain('@min-[744px]:flex-row');
    expect(head.classList).toContain('@min-[744px]:flex-[3_1_480px]');
    expect(stub.classList).toContain('@min-[744px]:flex-[1_1_264px]');
    expect(all).toContain('@min-[744px]:text-[44px]');
  });

  it('erro genérico: não fala de rede; código 500, título "Algo deu errado"', () => {
    render(<ErrorTicket kind="error" requested="GET /reservations" actions={[back]} />);
    const card = screen.getByRole('alert');
    expect(card).toHaveAccessibleName('Algo deu errado');
    expect(card).not.toHaveTextContent('A API não respondeu');
    expect(within(card).getByText('500')).toBeInTheDocument();
    expect(within(card).getByText('Pedido')).toBeInTheDocument();
  });
});
