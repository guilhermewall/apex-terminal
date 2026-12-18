import { cx } from '@/components/ui/cx';
import type { BoardTone } from '@/lib/admin/board';
import { BOARD_TONE_CLASS } from './board-tones';

/**
 * Legenda do mapa com os seis estados (AdminSlots.dc.html:79-86, `.lg` :27-28; celular
 * MobileAdminSlots.dc.html:56-63, `.lg` :20-21). Os rótulos são os do protótipo ("Confirmado",
 * "Check-in"), não os dos selos. A amostra usa as cores do bloco (BOARD_TONE_CLASS), com as
 * listras do cancelado mais finas (3px, :85). É decorativa: o texto diz o estado.
 */
const ITEMS: Array<{ label: string; tone: BoardTone }> = [
  { label: 'Livre', tone: 'free' },
  { label: 'Pendente', tone: 'pending' },
  { label: 'Confirmado', tone: 'confirmed' },
  { label: 'Check-in', tone: 'checked-in' },
  { label: 'Concluído', tone: 'completed' },
  { label: 'Cancelado', tone: 'cancelled' },
];

export function BoardLegend({ variant }: { variant: 'desktop' | 'mobile' }) {
  const desktop = variant === 'desktop';
  return (
    <div
      className={cx(
        'flex flex-wrap text-ink-tertiary',
        desktop ? 'gap-x-4 gap-y-2 text-[13px]' : 'gap-x-3 gap-y-1.5 text-xs',
      )}
    >
      {ITEMS.map(({ label, tone }) => (
        <span
          key={label}
          data-legend-item
          className={cx(
            'inline-flex items-center',
            desktop ? 'gap-1.5' : 'gap-[5px] whitespace-nowrap',
          )}
        >
          <i
            aria-hidden="true"
            className={cx(
              'box-border inline-block rounded-[3px]',
              desktop ? 'h-2.5 w-3.5' : 'h-[9px] w-3',
              'border [--stripe:3px]',
              BOARD_TONE_CLASS[tone].block,
            )}
          />
          {label}
        </span>
      ))}
    </div>
  );
}
