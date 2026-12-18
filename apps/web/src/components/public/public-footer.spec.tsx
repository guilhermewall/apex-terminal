import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PublicFooter, swaggerUrl } from './public-footer';

describe('swaggerUrl', () => {
  it('a UI do Swagger da API fica em /docs (SwaggerModule.setup("docs"))', () => {
    expect(swaggerUrl('http://localhost:3333')).toBe('http://localhost:3333/docs');
    expect(swaggerUrl('https://api.exemplo.com/')).toBe('https://api.exemplo.com/docs');
  });
});

describe('PublicFooter', () => {
  const docs = 'http://localhost:3333/docs';

  it('links do rodapé: GitHub, Swagger da API e Entrar', () => {
    render(<PublicFooter signedIn={false} apiDocsUrl={docs} />);
    const nav = screen.getByRole('navigation', { name: 'Rodapé' });
    expect(within(nav).getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/guilhermewall/apex-terminal',
    );
    expect(
      within(nav).getByRole('link', { name: 'Documentação da API (Swagger)' }),
    ).toHaveAttribute('href', docs);
    expect(within(nav).getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login');
    for (const link of within(nav).getAllByRole('link')) expect(link).toHaveClass('min-h-11');
  });

  it('com sessão válida, o último link é "Minhas reservas"', () => {
    render(<PublicFooter signedIn apiDocsUrl={docs} />);
    const nav = screen.getByRole('navigation', { name: 'Rodapé' });
    expect(within(nav).getByRole('link', { name: 'Minhas reservas' })).toHaveAttribute(
      'href',
      '/reservations',
    );
  });

  it('assinatura, marca e frase do protótipo, em navy', () => {
    render(<PublicFooter signedIn={false} apiDocsUrl={docs} />);
    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveClass('bg-navy', 'text-white');
    expect(within(footer).getByText('© 2026 Guilherme Peixoto, Apex T.')).toBeVisible();
    // A frase só existe no desktop (Home.dc.html:245; MobileHome não tem).
    expect(within(footer).getByText('Reservas do terminal de aviação executiva.')).toHaveClass(
      'hidden',
      'md:block',
    );
  });
});
