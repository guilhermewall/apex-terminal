import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PublicShell } from './public-shell';

describe('PublicShell', () => {
  it('conteúdo da página e o rodapé público, com a sessão decidindo o último link', () => {
    render(
      <PublicShell signedIn apiDocsUrl="http://api/docs">
        <main>conteúdo</main>
      </PublicShell>,
    );
    expect(screen.getByRole('main')).toHaveTextContent('conteúdo');
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Minhas reservas' })).toHaveAttribute(
      'href',
      '/reservations',
    );
    expect(screen.getByRole('link', { name: 'Documentação da API (Swagger)' })).toHaveAttribute(
      'href',
      'http://api/docs',
    );
  });
});
