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
});
