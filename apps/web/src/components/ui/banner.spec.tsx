import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Banner } from './banner';

describe('Banner', () => {
  it('erro usa role="alert" com título e texto', () => {
    render(
      <Banner tone="error" title="Não foi possível atualizar as reservas.">
        A API não respondeu depois de 3 tentativas.
      </Banner>,
    );
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível atualizar as reservas.');
    expect(alert).toHaveTextContent('A API não respondeu depois de 3 tentativas.');
    expect(alert).toHaveAttribute('data-tone', 'error');
  });

  it.each(['warning', 'info', 'success'] as const)('%s usa role="status"', (tone) => {
    render(<Banner tone={tone} title="Aviso" />);
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', tone);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('renderiza a ação', () => {
    render(
      <Banner
        tone="warning"
        title="Sua sessão expirou."
        action={<a href="/login">Entrar de novo</a>}
      />,
    );
    expect(screen.getByRole('link', { name: 'Entrar de novo' })).toHaveAttribute('href', '/login');
  });
});
