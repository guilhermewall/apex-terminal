import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const loginActionMock = vi.fn();
vi.mock('./actions', () => ({
  loginAction: (...args: unknown[]) => loginActionMock(...args),
}));

import { LoginForm } from './login-form';

beforeEach(() => loginActionMock.mockReset());

describe('LoginForm', () => {
  it('valida no client com loginBody e mostra os erros no campo sem chamar a action', async () => {
    render(<LoginForm next="/reservations" label="Entrar" />);
    await userEvent.type(screen.getByLabelText('E-mail'), 'agent@apex');
    await userEvent.type(screen.getByLabelText('Senha'), 'senha');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('E-mail')).toHaveAccessibleDescription(
      'Informe um e-mail válido.',
    );
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription(
      'A senha precisa ter ao menos 8 caracteres.',
    );
    expect(loginActionMock).not.toHaveBeenCalled();
  });

  it('com dados válidos envia e-mail, senha e next para a action e mostra o erro do formulário', async () => {
    loginActionMock.mockResolvedValueOnce({
      formError: 'E-mail ou senha incorretos.',
      values: { email: 'agent@apex.dev' },
    });
    render(<LoginForm next="/reservations/new?slotId=abc" label="Entrar e continuar a reserva" />);
    await userEvent.type(screen.getByLabelText('E-mail'), 'agent@apex.dev');
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-longa-ok');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar e continuar a reserva' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.');
    const data = loginActionMock.mock.calls[0]![1] as FormData;
    expect(data.get('email')).toBe('agent@apex.dev');
    expect(data.get('password')).toBe('senha-longa-ok');
    expect(data.get('next')).toBe('/reservations/new?slotId=abc');
    expect(screen.getByLabelText('E-mail')).toHaveValue('agent@apex.dev');
  });

  it('rótulo do botão pode mudar no desktop (sessão expirada)', () => {
    render(
      <LoginForm
        next="/reservations"
        label="Entrar"
        desktopLabel="Entrar e voltar para Reservas"
      />,
    );
    const button = screen.getByRole('button');
    expect(button).toHaveTextContent('Entrar');
    expect(button).toHaveTextContent('Entrar e voltar para Reservas');
  });
});
