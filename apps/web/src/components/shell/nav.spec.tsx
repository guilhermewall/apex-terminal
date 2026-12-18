import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let pathname = '/reservations';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('@/app/(app)/logout-action', () => ({ logoutAction: vi.fn() }));

import { isNavItemActive, navItemsFor } from './nav-items';
import { SideNav } from './nav';

const user = (role: 'ADMIN' | 'AGENT' | 'VIEWER', name = 'Marina Alves') => ({ name, role });

describe('navItemsFor', () => {
  it('"Reservas" para todos os papéis', () => {
    for (const role of ['ADMIN', 'AGENT', 'VIEWER'] as const) {
      expect(navItemsFor(role).map((i) => i.label)).toContain('Reservas');
    }
  });

  it('"Nova reserva" só para AGENT e ADMIN', () => {
    expect(navItemsFor('AGENT').map((i) => i.label)).toContain('Nova reserva');
    expect(navItemsFor('ADMIN').map((i) => i.label)).toContain('Nova reserva');
    expect(navItemsFor('VIEWER').map((i) => i.label)).not.toContain('Nova reserva');
  });

  it('"Slots" só para ADMIN, apontando para /admin/slots', () => {
    expect(navItemsFor('ADMIN').find((i) => i.label === 'Slots')?.href).toBe('/admin/slots');
    expect(navItemsFor('AGENT').map((i) => i.label)).not.toContain('Slots');
    expect(navItemsFor('VIEWER').map((i) => i.label)).not.toContain('Slots');
  });

  it('ordem do protótipo: Reservas, Nova reserva, Slots', () => {
    expect(navItemsFor('ADMIN').map((i) => i.label)).toEqual(['Reservas', 'Nova reserva', 'Slots']);
  });
});

describe('isNavItemActive', () => {
  it('"Reservas" fica ativo na lista e no detalhe, não na nova reserva', () => {
    expect(isNavItemActive('/reservations', '/reservations')).toBe(true);
    expect(isNavItemActive('/reservations', '/reservations/3f2a')).toBe(true);
    expect(isNavItemActive('/reservations', '/reservations/new')).toBe(false);
    expect(isNavItemActive('/reservations/new', '/reservations/new')).toBe(true);
  });

  it('não confunde prefixos parecidos', () => {
    expect(isNavItemActive('/reservations', '/reservationsx')).toBe(false);
    expect(isNavItemActive('/admin/slots', '/admin/slots/abc')).toBe(true);
    expect(isNavItemActive('/reservations', '/forbidden')).toBe(false);
  });
});

describe('SideNav', () => {
  beforeEach(() => {
    pathname = '/reservations';
  });

  it('VIEWER: só "Reservas", sem "Nova reserva" nem "Slots"', () => {
    render(<SideNav user={user('VIEWER', 'Lia Campos')} />);
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    expect(within(nav).getByRole('link', { name: 'Reservas' })).toHaveAttribute(
      'href',
      '/reservations',
    );
    expect(within(nav).queryByRole('link', { name: 'Nova reserva' })).toBeNull();
    expect(within(nav).queryByRole('link', { name: 'Slots' })).toBeNull();
  });

  it('ADMIN: "Slots" aponta para /admin/slots', () => {
    render(<SideNav user={user('ADMIN', 'Paulo Reis')} />);
    expect(screen.getByRole('link', { name: 'Slots' })).toHaveAttribute('href', '/admin/slots');
    expect(screen.getByRole('link', { name: 'Nova reserva' })).toHaveAttribute(
      'href',
      '/reservations/new',
    );
  });

  it('marca o item ativo com aria-current="page"', () => {
    pathname = '/reservations/new';
    render(<SideNav user={user('AGENT')} />);
    expect(screen.getByRole('link', { name: 'Nova reserva' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Reservas' })).not.toHaveAttribute('aria-current');
  });

  it('área do usuário: iniciais, nome, papel e o botão "Sair"', () => {
    render(<SideNav user={user('AGENT')} />);
    expect(screen.getByText('MA')).toBeInTheDocument();
    expect(screen.getByText('Marina Alves')).toBeInTheDocument();
    expect(screen.getByText('Agente')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sair' })).toHaveAttribute('type', 'submit');
  });

  it('o logo leva à Home pública', () => {
    render(<SideNav user={user('AGENT')} />);
    expect(screen.getByRole('link', { name: 'Apex Terminal, início público' })).toHaveAttribute(
      'href',
      '/',
    );
  });
});
