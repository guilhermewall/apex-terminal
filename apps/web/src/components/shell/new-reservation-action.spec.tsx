import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NewReservationAction } from './new-reservation-action';

describe('NewReservationAction (cabeçalho da listagem)', () => {
  it.each(['AGENT', 'ADMIN'] as const)('%s vê o botão "Nova reserva"', (role) => {
    render(<NewReservationAction role={role} />);
    expect(screen.getByRole('link', { name: 'Nova reserva' })).toHaveAttribute(
      'href',
      '/reservations/new',
    );
    expect(screen.queryByText('Acesso de leitura')).toBeNull();
  });

  it('VIEWER vê o chip "Acesso de leitura" no lugar do botão', () => {
    render(<NewReservationAction role="VIEWER" />);
    expect(screen.getByText('Acesso de leitura')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Nova reserva' })).toBeNull();
  });
});
