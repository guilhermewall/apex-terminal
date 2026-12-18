import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/(app)/logout-action', () => ({ logoutAction: vi.fn() }));

import { UserMenu } from './user-menu';

describe('UserMenu (header mobile)', () => {
  it('avatar com o rótulo do protótipo e o menu fechado', () => {
    render(<UserMenu user={{ name: 'Marina Alves', role: 'AGENT' }} />);
    const trigger = screen.getByRole('button', { name: 'Conta de Marina Alves, agente' });
    expect(trigger).toHaveTextContent('MA');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Sair' })).toBeNull();
  });

  it('pílula sobre a foto do Detalhe (MobileDetail.dc.html:30): "Nome, papel" visível, mesmo menu', async () => {
    const user = userEvent.setup();
    render(<UserMenu user={{ name: 'Lia Campos', role: 'VIEWER' }} trigger="pill" />);
    const trigger = screen.getByRole('button', {
      name: 'Conta de Lia Campos, acesso de leitura',
    });
    expect(trigger).toHaveTextContent('Lia Campos, leitura');
    await user.click(trigger);
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument();
  });

  it('abre com nome, papel e "Sair"; Esc fecha e devolve o foco', async () => {
    const user = userEvent.setup();
    render(<UserMenu user={{ name: 'Lia Campos', role: 'VIEWER' }} />);
    const trigger = screen.getByRole('button', {
      name: 'Conta de Lia Campos, acesso de leitura',
    });
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Leitura')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sair' })).toHaveAttribute('type', 'submit');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Sair' })).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('clique fora fecha', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <p>fora</p>
        <UserMenu user={{ name: 'Paulo Reis', role: 'ADMIN' }} />
      </div>,
    );
    await user.click(screen.getByRole('button', { name: 'Conta de Paulo Reis, admin' }));
    await user.click(screen.getByText('fora'));
    expect(screen.queryByRole('button', { name: 'Sair' })).toBeNull();
  });
});
