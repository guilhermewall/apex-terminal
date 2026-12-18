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

  it('vertical responsivo: decide pela largura do próprio cartão (container query de 600px), não do viewport', () => {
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
    // As metades do Detalhe precisam de 380 + 220 = 600px do cartão para caber lado a lado.
    expect(card.classList).toContain('@container');
    const layout = head.parentElement as HTMLElement;
    expect(layout).toBe(stub.parentElement);
    expect(layout.classList).toContain('flex-col');
    expect(layout.classList).toContain('@min-[600px]:flex-row');
    expect(head.classList).toContain('tk-t');
    expect(head.classList).toContain('@min-[600px]:tk-l');
    expect(stub.classList).toContain('tk-b');
    expect(stub.classList).toContain('@min-[600px]:tk-r');
    expect(stub.querySelector('[data-perforation="horizontal"]')?.classList).toContain(
      '@min-[600px]:hidden',
    );
    expect(stub.querySelector('[data-perforation="vertical"]')?.classList).toContain(
      '@min-[600px]:block',
    );
    // Nenhuma decisão de orientação pelo viewport.
    for (const el of [layout, head, stub]) {
      expect([...el.classList].some((c) => c.startsWith('md:'))).toBe(false);
    }
  });

  it('breakpoint 744 (cartão de erro): todas as trocas usam @min-[744px], nenhuma @min-[600px]', () => {
    render(
      <TicketCard
        aria-label="Cartão"
        orientation="vertical"
        responsive
        breakpoint={744}
        shadow="raised"
        head={<p>cabeça</p>}
        stub={<p>canhoto</p>}
      />,
    );
    const card = screen.getByLabelText('Cartão');
    const { head, stub } = halves(card);
    const layout = head.parentElement as HTMLElement;
    expect(layout.classList).toContain('@min-[744px]:flex-row');
    expect(head.classList).toContain('@min-[744px]:tk-l');
    expect(head.classList).toContain('@min-[744px]:flex-[3_1_0%]');
    expect(stub.classList).toContain('@min-[744px]:tk-r');
    expect(stub.classList).toContain('@min-[744px]:flex-[1_1_0%]');
    expect(stub.querySelector('[data-perforation="horizontal"]')?.classList).toContain(
      '@min-[744px]:hidden',
    );
    expect(stub.querySelector('[data-perforation="vertical"]')?.classList).toContain(
      '@min-[744px]:block',
    );
    for (const el of [layout, head, stub, ...stub.querySelectorAll('[data-perforation]')]) {
      expect([...el.classList].some((c) => c.includes('@min-[600px]'))).toBe(false);
    }
  });

  it('breakpoint 720 (Detalhe): todas as trocas usam @min-[720px]', () => {
    render(
      <TicketCard
        aria-label="Cartão"
        orientation="vertical"
        responsive
        breakpoint={720}
        shadow="float"
        head={<p>cabeça</p>}
        stub={<p>canhoto</p>}
      />,
    );
    const { head, stub } = halves(screen.getByLabelText('Cartão'));
    const layout = head.parentElement as HTMLElement;
    expect(layout.classList).toContain('@min-[720px]:flex-row');
    expect(head.classList).toContain('@min-[720px]:tk-l');
    expect(stub.classList).toContain('@min-[720px]:tk-r');
    expect(stub.querySelector('[data-perforation="horizontal"]')?.classList).toContain(
      '@min-[720px]:hidden',
    );
    for (const el of [layout, head, stub, ...stub.querySelectorAll('[data-perforation]')]) {
      expect([...el.classList].some((c) => c.includes('@min-[600px]'))).toBe(false);
    }
  });

  it('sem responsive, horizontal e vertical não viram container (largura segue o conteúdo)', () => {
    render(
      <TicketCard
        aria-label="Cartão"
        orientation="vertical"
        shadow="float"
        head={<p>cabeça</p>}
        stub={<p>canhoto</p>}
      />,
    );
    expect(screen.getByLabelText('Cartão').classList).not.toContain('@container');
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
