import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Button } from './button';
import { Dialog, DialogClose } from './dialog';

function Example() {
  return (
    <Dialog
      trigger={<Button>Cancelar reserva</Button>}
      title="Cancelar a reserva APX-9F1A?"
      description="Uma reserva cancelada não pode ser reaberta."
    >
      <DialogClose asChild>
        <Button variant="secondary">Manter reserva</Button>
      </DialogClose>
    </Dialog>
  );
}

describe('Dialog', () => {
  it('abre pelo gatilho, com título e descrição acessíveis', async () => {
    const user = userEvent.setup();
    render(<Example />);
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Cancelar reserva' }));
    const dialog = screen.getByRole('dialog', { name: 'Cancelar a reserva APX-9F1A?' });
    expect(dialog).toHaveAccessibleDescription('Uma reserva cancelada não pode ser reaberta.');
  });

  it('fecha com Escape e devolve o foco ao gatilho', async () => {
    const user = userEvent.setup();
    render(<Example />);
    const trigger = screen.getByRole('button', { name: 'Cancelar reserva' });
    await user.click(trigger);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('fecha pelo botão de fechar', async () => {
    const user = userEvent.setup();
    render(<Example />);
    await user.click(screen.getByRole('button', { name: 'Cancelar reserva' }));
    await user.click(screen.getByRole('button', { name: 'Manter reserva' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
