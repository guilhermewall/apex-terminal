import { ReservationStatus } from '@apex/contracts';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { STATUS_META } from '@/lib/reservations/status';
import { StatusBadge } from './status-badge';

describe('StatusBadge', () => {
  it.each(ReservationStatus.options)(
    '%s mostra o rótulo do protótipo e o tom do token',
    (status) => {
      render(<StatusBadge status={status} />);
      const { label, tone } = STATUS_META[status];
      const badge = screen.getByText(label);
      // O status não é só cor: o rótulo está no texto, e o tom vem dos tokens --color-status-<tone>-*.
      expect(badge).toHaveAttribute('data-tone', tone);
      expect(badge.className).toContain(`bg-status-${tone}-bg`);
      expect(badge.className).toContain(`text-status-${tone}-fg`);
    },
  );
});

describe('StatusBadge tamanhos', () => {
  it('xs (cartão do MobileList): 4px 10px e altura de linha normal', () => {
    render(<StatusBadge status="PENDING" size="xs" />);
    const badge = screen.getByText('Pendente');
    expect(badge.className).toContain('py-1');
    expect(badge.className).toContain('px-2.5');
    expect(badge.className).toContain('leading-[normal]');
    expect(badge.className).not.toContain('py-[5px]');
  });
});
