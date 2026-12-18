import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LiveStatus } from './live-status';

/*
 * Indicador da faixa da listagem (Reservations.dc.html:49, MobileList.dc.html:27) e os estados
 * degradados do Ruling R3 do plano de tempo real. 17:52Z = 14:52 em São Paulo.
 */
const AT = '2026-12-17T17:52:00Z';

const dot = (container: HTMLElement) => container.querySelector('[aria-hidden="true"]');

describe('LiveStatus', () => {
  it.each([
    ['live', false, 'Atualizando ao vivo, última às 14:52'],
    ['live', true, 'Ao vivo'],
    ['reconnecting', false, 'Reconectando, última às 14:52'],
    ['reconnecting', true, 'Reconectando'],
    ['offline', false, 'Atualizado às 14:52'],
    ['offline', true, 'Atualizado às 14:52'],
  ] as const)('%s (compacto: %s): "%s"', (state, compact, text) => {
    const { container } = render(<LiveStatus state={state} at={AT} compact={compact} />);
    // O texto visível (o que não é o ponto nem a região só do leitor de tela).
    const visible = [...container.firstElementChild!.children].filter(
      (el) => !el.hasAttribute('aria-hidden') && !el.classList.contains('sr-only'),
    );
    expect(visible.map((el) => el.textContent)).toEqual([text]);
  });

  it('ao vivo: ponto verde com halo e texto #A8E6D2 (protótipo)', () => {
    const { container } = render(<LiveStatus state="live" at={AT} />);
    expect(dot(container)).toHaveClass('bg-live-dot', 'shadow-live-halo', 'size-2');
    expect(container.firstElementChild).toHaveClass('text-live-text', 'text-[13px]', 'gap-2');
  });

  it('compacto: ponto de 7px e respiro de 6px', () => {
    const { container } = render(<LiveStatus state="live" at={AT} compact />);
    expect(dot(container)).toHaveClass('size-[7px]');
    expect(container.firstElementChild).toHaveClass('gap-1.5');
  });

  it('reconectando: ponto âmbar (token do status pendente), sem o halo verde', () => {
    const { container } = render(<LiveStatus state="reconnecting" at={AT} />);
    expect(dot(container)).toHaveClass('bg-status-pending-dot');
    expect(dot(container)).not.toHaveClass('bg-live-dot', 'shadow-live-halo');
  });

  it('sem conexão: sem ponto', () => {
    const { container } = render(<LiveStatus state="offline" at={AT} />);
    expect(dot(container)).toBeNull();
  });

  it.each([
    ['live', 'Atualizando ao vivo'],
    ['reconnecting', 'Reconectando'],
    ['offline', 'Sem atualização ao vivo'],
  ] as const)(
    'aria-live só anuncia a troca de estado (%s: "%s"), numa região visualmente oculta',
    (state, word) => {
      const { container } = render(<LiveStatus state={state} at={AT} compact />);
      const regions = container.querySelectorAll('[aria-live]');
      expect(regions).toHaveLength(1);
      expect(regions[0]).toHaveAttribute('aria-live', 'polite');
      expect(regions[0]).toHaveClass('sr-only');
      expect(regions[0]).toHaveTextContent(new RegExp(`^${word}$`));
    },
  );

  it('a linha visível ("última às HH:MM") não é região viva: não é anunciada a cada releitura', () => {
    render(<LiveStatus state="live" at={AT} />);
    const visible = screen.getByText('Atualizando ao vivo, última às 14:52');
    expect(visible.closest('[aria-live]')).toBeNull();
  });
});
