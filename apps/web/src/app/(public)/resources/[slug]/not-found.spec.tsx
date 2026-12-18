import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/resources/nao-existe' }));

import ResourceNotFound from './not-found';

describe('ResourceNotFound', () => {
  it('cartão 404 com o endereço pedido e a volta para os horários livres', () => {
    render(<ResourceNotFound />);
    expect(screen.getByRole('heading', { name: 'Recurso não encontrado' })).toBeInTheDocument();
    expect(screen.getByText('/resources/nao-existe')).toBeInTheDocument();
    // O cartão desenha as ações duas vezes (desktop e celular).
    for (const link of screen.getAllByRole('link', { name: 'Ver horários livres' })) {
      expect(link).toHaveAttribute('href', '/');
    }
  });
});
