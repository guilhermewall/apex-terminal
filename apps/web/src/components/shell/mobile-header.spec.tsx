import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/(app)/logout-action', () => ({ logoutAction: vi.fn() }));

import { MobileHeader } from './mobile-header';

describe('MobileHeader', () => {
  it('logo "apex" para a Home, avatar da conta e o resto do header da tela', () => {
    render(
      <MobileHeader user={{ name: 'Marina Alves', role: 'AGENT' }}>
        <h1>Reservas</h1>
      </MobileHeader>,
    );
    const home = screen.getByRole('link', { name: 'Apex Terminal, início público' });
    expect(home).toHaveAttribute('href', '/');
    expect(home).toHaveTextContent(/^apex$/);
    expect(screen.getByRole('button', { name: 'Conta de Marina Alves, agente' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Reservas' })).toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveClass('bg-navy', 'md:hidden');
  });

  it('VIEWER: "Conta de Lia Campos, acesso de leitura"', () => {
    render(<MobileHeader user={{ name: 'Lia Campos', role: 'VIEWER' }} />);
    expect(
      screen.getByRole('button', { name: 'Conta de Lia Campos, acesso de leitura' }),
    ).toBeInTheDocument();
  });
});
