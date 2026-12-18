import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TicketCard } from './ticket-card';

const halves = (card: HTMLElement) => {
  const head = screen.getByText('cabeça').closest('[data-ticket-half="head"]') as HTMLElement;
  const stub = screen.getByText('canhoto').closest('[data-ticket-half="stub"]') as HTMLElement;
  expect(card).toContainElement(head);
  expect(card).toContainElement(stub);
  return { head, stub };
};

describe('TicketCard', () => {
  it('horizontal: metade de cima com tk-t, de baixo com tk-b e o picote tracejado no canhoto', () => {
    render(
      <TicketCard
        aria-label="Cartão da reserva"
        orientation="horizontal"
        shadow="float"
        head={<p>cabeça</p>}
        stub={<p>canhoto</p>}
      />,
    );
    const card = screen.getByLabelText('Cartão da reserva');
    const { head, stub } = halves(card);
    expect(head.classList).toContain('tk-t');
    expect(stub.classList).toContain('tk-b');
    expect(head.classList).not.toContain('tk-l');
    expect(stub.classList).not.toContain('tk-r');
    const line = stub.querySelector('[data-perforation="horizontal"]');
    expect(line).not.toBeNull();
    expect(line).toHaveAttribute('aria-hidden', 'true');
    expect(stub.querySelector('[data-perforation="vertical"]')).toBeNull();
  });

  it('vertical: cabeça com tk-l, canhoto à direita com tk-r e o picote vertical', () => {
    render(
      <TicketCard
        aria-label="Cartão"
        orientation="vertical"
        shadow="float"
        head={<p>cabeça</p>}
        stub={<p>canhoto</p>}
      />,
    );
    const { head, stub } = halves(screen.getByLabelText('Cartão'));
    expect(head.classList).toContain('tk-l');
    expect(stub.classList).toContain('tk-r');
    expect(stub.querySelector('[data-perforation="vertical"]')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(stub.querySelector('[data-perforation="horizontal"]')).toBeNull();
  });

  it('vertical responsivo: horizontal abaixo de 768px e vertical a partir de md, só com classes', () => {
    render(
      <TicketCard
        aria-label="Cartão"
        orientation="vertical"
        responsive
        shadow="float"
        head={<p>cabeça</p>}
        stub={<p>canhoto</p>}
      />,
    );
    const card = screen.getByLabelText('Cartão');
    const { head, stub } = halves(card);
    expect(card.classList).toContain('flex-col');
    expect(card.classList).toContain('md:flex-row');
    expect(head.classList).toContain('tk-t');
    expect(head.classList).toContain('md:tk-l');
    expect(stub.classList).toContain('tk-b');
    expect(stub.classList).toContain('md:tk-r');
    expect(stub.querySelector('[data-perforation="horizontal"]')?.classList).toContain('md:hidden');
    expect(stub.querySelector('[data-perforation="vertical"]')?.classList).toContain('md:block');
  });

  it('a sombra segue o recorte (filter drop-shadow no wrapper) e o raio do vão é configurável', () => {
    render(
      <TicketCard
        aria-label="Cartão"
        orientation="horizontal"
        shadow="outline"
        notchRadius={12}
        radius={16}
        head={<p>cabeça</p>}
        stub={<p>canhoto</p>}
      />,
    );
    const card = screen.getByLabelText('Cartão');
    expect(card.className).toMatch(/drop-shadow/);
    expect(card.style.getPropertyValue('--tk-notch')).toBe('12px');
    expect(card.style.getPropertyValue('--tk-radius')).toBe('16px');
  });
});
