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
