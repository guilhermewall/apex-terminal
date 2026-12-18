import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { toHistoryItems } from '@/lib/reservations/detail';
import { HistoryTimeline } from './history-timeline';

const ITEMS = toHistoryItems([
  {
    id: 'h-1',
    fromStatus: null,
    toStatus: 'PENDING',
    actor: { id: 'u-ma', name: 'Marina Alves' },
    actorKind: 'USER',
    reason: null,
    occurredAt: '2026-12-16T21:02:00.000Z',
  },
  {
    id: 'h-2',
    fromStatus: 'PENDING',
    toStatus: 'CONFIRMED',
    actor: { id: 'u-pr', name: 'Paulo Reis' },
    actorKind: 'USER',
    reason: null,
    occurredAt: '2026-12-16T21:40:00.000Z',
  },
  {
    id: 'h-3',
    fromStatus: 'CONFIRMED',
    toStatus: 'CANCELLED',
    actor: null,
    actorKind: 'SYSTEM',
    reason: 'Voo remarcado pelo operador.',
    occurredAt: '2026-12-17T00:15:00.000Z',
  },
]);

describe('HistoryTimeline', () => {
  it.each(['desktop', 'mobile'] as const)(
    '%s: transição, quem fez, quando e motivo, da mais recente para a mais antiga',
    (variant) => {
      render(<HistoryTimeline items={ITEMS} variant={variant} />);
      const entries = within(screen.getByRole('list')).getAllByRole('listitem');
      expect(entries).toHaveLength(3);
      expect(entries[0]).toHaveTextContent('Cancelada');
      expect(entries[0]).toHaveTextContent('Sistema, 16 dez às 21:15');
      expect(entries[0]).toHaveTextContent('Motivo: Voo remarcado pelo operador.');
      expect(entries[1]).toHaveTextContent('de Pendente para Confirmada');
      expect(entries[1]).toHaveTextContent('Paulo Reis, 16 dez às 18:40');
      expect(entries[2]).toHaveTextContent('Reserva criada');
      expect(entries[2]).toHaveTextContent('Marina Alves, 16 dez às 18:02');
    },
  );

  it('a transição é para leitor de tela; o título visível é o do protótipo', () => {
    render(<HistoryTimeline items={ITEMS} variant="desktop" />);
    expect(screen.getByText('de Pendente para Confirmada', { exact: false })).toHaveClass(
      'sr-only',
    );
  });

  it('desktop: o fio liga os pontos e some no último', () => {
    const { container } = render(<HistoryTimeline items={ITEMS} variant="desktop" />);
    const lines = container.querySelectorAll('[data-history-line]');
    expect(lines).toHaveLength(3);
    expect(lines[2]).toHaveClass('bg-transparent');
    expect(lines[0]).toHaveClass('bg-border');
  });

  it('histórico indisponível: avisa sem derrubar a tela', () => {
    render(<HistoryTimeline items={null} variant="desktop" />);
    expect(screen.getByText('Não foi possível carregar o histórico agora.')).toBeInTheDocument();
  });
});
