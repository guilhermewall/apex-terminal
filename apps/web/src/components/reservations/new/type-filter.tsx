import { cx } from '@/components/ui/cx';
import type { TypeFilter as Filter } from '@/lib/reservations/new-reservation';

/**
 * Filtros de tipo em chips (raio 999, 40px; ativo navy 500, inativo branco com borda de input).
 * Desktop: quebra linha, 16px de respiro (NewReservation.dc.html:58-62,159). Celular: uma linha com
 * rolagem lateral sem barra, 14px de respiro (MobileNew.dc.html:87-93). O protótipo usa 40px; o
 * ::before estende a área de toque para 44px sem mudar o desenho.
 */
export function TypeFilter({
  options,
  value,
  onChange,
  variant,
}: {
  options: { value: Filter; label: string }[];
  value: Filter;
  onChange: (value: Filter) => void;
  variant: 'desktop' | 'mobile';
}) {
  return (
    <div
      role="group"
      aria-label="Tipo de recurso"
      className={cx(
        'flex gap-1.5',
        variant === 'desktop' ? 'flex-wrap' : 'scrollbar-none overflow-x-auto px-4 py-3.5',
      )}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option.value)}
            className={cx(
              'relative min-h-10 shrink-0 cursor-pointer rounded-chip border text-sm before:absolute before:inset-x-0 before:-inset-y-0.5',
              variant === 'desktop' ? 'px-4' : 'px-3.5',
              on
                ? 'border-navy bg-navy text-white' + (variant === 'desktop' ? ' font-medium' : '')
                : 'border-border-input bg-surface text-ink-tertiary hover:border-border-hover',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
