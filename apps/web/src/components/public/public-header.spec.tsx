import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { accountLink, PublicHeader } from './public-header';

describe('accountLink', () => {
  it('visitante: "Entrar" para /login; com sessão válida: "Minhas reservas" para /reservations', () => {
    expect(accountLink(false)).toEqual({ href: '/login', label: 'Entrar' });
    expect(accountLink(true)).toEqual({ href: '/reservations', label: 'Minhas reservas' });
  });
});

describe('PublicHeader', () => {
  it('logo leva ao início; âncoras Recursos e Dúvidas só no desktop', () => {
    render(<PublicHeader signedIn={false} />);
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Apex Terminal, início' })).toHaveAttribute(
      'href',
      '/',
    );
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    expect(within(nav).getByRole('link', { name: 'Recursos' })).toHaveAttribute(
      'href',
      '#recursos',
    );
    expect(within(nav).getByRole('link', { name: 'Dúvidas' })).toHaveAttribute('href', '#duvidas');
    // MobileHome.dc.html:41-44: no celular o header só tem o logo e o botão.
    expect(within(nav).getByRole('link', { name: 'Recursos' })).toHaveClass(
      'hidden',
      'md:inline-flex',
    );
    expect(within(nav).getByRole('link', { name: 'Dúvidas' })).toHaveClass(
      'hidden',
      'md:inline-flex',
    );
  });

  it('visitante: botão "Entrar" para /login', () => {
    render(<PublicHeader signedIn={false} />);
    const enter = screen.getByRole('link', { name: 'Entrar' });
    expect(enter).toHaveAttribute('href', '/login');
    expect(enter).toHaveClass('h-11', 'bg-white', 'text-navy', 'rounded-button');
    expect(screen.queryByRole('link', { name: 'Minhas reservas' })).toBeNull();
  });

  it('com sessão válida: "Minhas reservas" para /reservations', () => {
    render(<PublicHeader signedIn />);
    expect(screen.getByRole('link', { name: 'Minhas reservas' })).toHaveAttribute(
      'href',
      '/reservations',
    );
    expect(screen.queryByRole('link', { name: 'Entrar' })).toBeNull();
  });
});
