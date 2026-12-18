import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BoardLegend } from './board-legend';
import { BOARD_TONE_CLASS } from './board-tones';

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
      // as cores vêm do bloco do mapa, sem soletrar os tons de novo
      const tones = [
        'free',
        'pending',
        'confirmed',
        'checked-in',
        'completed',
        'cancelled',
      ] as const;
      items.forEach((item, i) => {
        for (const cls of BOARD_TONE_CLASS[tones[i]!].block.split(' ')) {
          expect(item.querySelector('i')!.classList).toContain(cls);
        }
      });
      // listras do cancelado mais finas que as do bloco (3px, AdminSlots.dc.html:85)
      expect(screen.getByText('Cancelado').querySelector('i')!.className).toContain(
        '[--stripe:3px]',
      );
    },
  );
});
