import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => '/reservations/abc',
  useRouter: () => ({ refresh }),
}));

import { ErrorBoundaryTicket } from './error-boundary-ticket';

describe('ErrorBoundaryTicket (error.tsx)', () => {
  it('genérico: não afirma que a API caiu; mostra o pedido', () => {
    render(<ErrorBoundaryTicket reset={vi.fn()} />);
    const card = screen.getByRole('alert');
    expect(card).toHaveAccessibleName('Algo deu errado');
    expect(card).not.toHaveTextContent('A API não respondeu');
    expect(card).toHaveTextContent('/reservations/abc');
    expect(card).not.toHaveTextContent('GET');
  });

  it('"Tentar novamente" refaz o RSC e limpa o boundary', async () => {
    const reset = vi.fn();
    render(<ErrorBoundaryTicket reset={reset} />);
    await userEvent.click(
      screen.getAllByRole('button', { name: 'Tentar novamente', hidden: true })[0]!,
    );
    expect(refresh).toHaveBeenCalledOnce();
    expect(reset).toHaveBeenCalledOnce();
  });
});
