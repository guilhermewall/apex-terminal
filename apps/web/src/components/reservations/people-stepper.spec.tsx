import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { PeopleStepper } from './people-stepper';

function Controlled({ initial, max, min }: { initial: number; max: number; min?: number }) {
  const [value, setValue] = useState(initial);
  return <PeopleStepper name="peopleCount" value={value} onChange={setValue} min={min} max={max} />;
}

const dec = () => screen.getByRole('button', { name: 'Menos uma pessoa' });
const inc = () => screen.getByRole('button', { name: 'Mais uma pessoa' });

describe('PeopleStepper', () => {
  it('sobe e desce pelos botões e o input oculto carrega o valor', async () => {
    const user = userEvent.setup();
    const { container } = render(<Controlled initial={3} max={12} />);
    await user.click(inc());
    expect(screen.getByRole('status')).toHaveTextContent('4');
    await user.click(dec());
    await user.click(dec());
    expect(screen.getByRole('status')).toHaveTextContent('2');
    const hidden = container.querySelector('input[type="hidden"][name="peopleCount"]');
    expect(hidden).toHaveValue('2');
  });

  it('não desce de min e desabilita "Menos uma pessoa" no limite', async () => {
    const user = userEvent.setup();
    render(<Controlled initial={2} min={1} max={12} />);
    await user.click(dec());
    expect(dec()).toBeDisabled();
    await user.click(dec());
    expect(screen.getByRole('status')).toHaveTextContent('1');
    expect(inc()).toBeEnabled();
  });

  it('não passa de max e desabilita "Mais uma pessoa" no limite', async () => {
    const user = userEvent.setup();
    render(<Controlled initial={5} max={6} />);
    await user.click(inc());
    expect(inc()).toBeDisabled();
    await user.click(inc());
    expect(screen.getByRole('status')).toHaveTextContent('6');
  });

  it('acima de max (o recurso mudou), "−" desce de um em um, sem pular para max', async () => {
    const user = userEvent.setup();
    render(<Controlled initial={18} max={16} />);
    expect(inc()).toBeDisabled();
    await user.click(dec());
    expect(screen.getByRole('status')).toHaveTextContent('17');
    await user.click(dec());
    expect(screen.getByRole('status')).toHaveTextContent('16');
    await user.click(dec());
    expect(screen.getByRole('status')).toHaveTextContent('15');
  });

  it('teclado: seta para cima aumenta, seta para baixo diminui, sempre dentro dos limites', async () => {
    const user = userEvent.setup();
    render(<Controlled initial={1} max={3} />);
    inc().focus();
    await user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}');
    expect(screen.getByRole('status')).toHaveTextContent('3');
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('status')).toHaveTextContent('2');
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('status')).toHaveTextContent('1');
  });

  it('quando o botão usado chega ao limite, o foco vai para o outro (não se perde)', async () => {
    const user = userEvent.setup();
    render(<Controlled initial={5} max={6} />);
    await user.click(inc());
    expect(inc()).toBeDisabled();
    expect(dec()).toHaveFocus();
  });

  it('o grupo é rotulado por "Pessoas" e o erro fica ligado por aria-describedby', () => {
    const onChange = vi.fn();
    render(
      <PeopleStepper
        name="peopleCount"
        value={14}
        onChange={onChange}
        max={30}
        error="O Gate E2 recebe até 16 pessoas. Reduza o grupo ou escolha outro gate."
      />,
    );
    const group = screen.getByRole('group', { name: 'Pessoas' });
    const error = screen.getByText(/recebe até 16 pessoas/);
    expect(group).toHaveAttribute('aria-describedby', error.id);
    expect(group).toHaveAttribute('aria-invalid', 'true');
  });

  it('sem `name` não renderiza input oculto (o formulário pode ter um stepper por breakpoint)', () => {
    const { container } = render(<PeopleStepper value={2} onChange={() => {}} max={12} />);
    expect(container.querySelector('input[type="hidden"]')).toBeNull();
  });
});
