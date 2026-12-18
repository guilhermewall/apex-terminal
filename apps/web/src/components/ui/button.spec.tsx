import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from './button';

describe('Button', () => {
  it('é type="button" por padrão (não envia formulário sem querer)', () => {
    render(<Button>Confirmar reserva</Button>);
    expect(screen.getByRole('button', { name: 'Confirmar reserva' })).toHaveAttribute(
      'type',
      'button',
    );
  });

  it('pending desabilita, marca aria-busy e anuncia o envio', () => {
    render(
      <Button type="submit" pending pendingLabel="Criando reserva…">
        Criar reserva
      </Button>,
    );
    const button = screen.getByRole('button', { name: /Criar reserva/ });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Criando reserva…')).toHaveAttribute('aria-live', 'polite');
  });

  it('sem pending fica habilitado e sem aria-busy', () => {
    render(<Button variant="danger">Cancelar reserva</Button>);
    const button = screen.getByRole('button', { name: 'Cancelar reserva' });
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute('aria-busy');
  });

  it('padding horizontal por variante, como no protótipo', () => {
    render(
      <>
        <Button size="xl">Voltar às reservas</Button>
        <Button size="xl" variant="secondary">
          Entrar com outra conta
        </Button>
        <Button size="touch" variant="danger-secondary">
          Cancelar
        </Button>
        <Button size="touch">Fazer check-in</Button>
      </>,
    );
    const cls = (name: string) => screen.getByRole('button', { name }).classList;
    expect(cls('Voltar às reservas')).toContain('px-[22px]'); // ErrorPage primária
    expect(cls('Entrar com outra conta')).toContain('px-5'); // ErrorPage secundária, 20px
    expect(cls('Cancelar')).toContain('px-[18px]'); // MobileDetail "Cancelar"
    expect(cls('Fazer check-in')).toContain('px-[22px]');
  });

  it('danger usa o token de hover de erro', () => {
    render(<Button variant="danger">Cancelar reserva</Button>);
    expect(screen.getByRole('button').className).toContain('enabled:hover:bg-error-hover');
  });
});
