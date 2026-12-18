import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BoardLegend } from './board-legend';

describe('BoardLegend (AdminSlots.dc.html:79-86, MobileAdminSlots.dc.html:56-63)', () => {
  it.each(['desktop', 'mobile'] as const)(
    '%s: os seis estados, na ordem e com os rótulos do protótipo',
    (variant) => {
      const { container } = render(<BoardLegend variant={variant} />);
      const items = [...container.querySelectorAll('[data-legend-item]')];
      expect(items.map((i) => i.textContent)).toEqual([
        'Livre',
        'Pendente',
        'Confirmado',
        'Check-in',
        'Concluído',
        'Cancelado',
      ]);
      // a amostra é decorativa: o rótulo diz o estado
      for (const item of items) {
        expect(item.querySelector('i')).toHaveAttribute('aria-hidden', 'true');
      }
      expect(screen.getByText('Cancelado').querySelector('i')!.className).toContain(
        'border-dashed',
      );
    },
  );
});
