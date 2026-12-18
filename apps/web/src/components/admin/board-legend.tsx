import { cx } from '@/components/ui/cx';

/**
 * Legenda do mapa com os seis estados (AdminSlots.dc.html:79-86, `.lg` :27-28; celular
 * MobileAdminSlots.dc.html:56-63, `.lg` :20-21). Os rótulos são os do protótipo ("Confirmado",
 * "Check-in"), não os dos selos. A amostra é decorativa: o texto diz o estado.
 */
const ITEMS = [
  { label: 'Livre', swatch: 'border border-slot-free-border bg-tint' },
  { label: 'Pendente', swatch: 'border border-status-pending-dot bg-slot-pending-bg' },
  { label: 'Confirmado', swatch: 'bg-navy' },
  { label: 'Check-in', swatch: 'bg-status-checked-in-dot' },
  { label: 'Concluído', swatch: 'border border-ink-disabled bg-slot-completed-bg' },
  { label: 'Cancelado', swatch: 'slot-stripes-sm border border-dashed border-error-border' },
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
      {ITEMS.map(({ label, swatch }) => (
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
              swatch,
            )}
          />
          {label}
        </span>
      ))}
    </div>
  );
}
