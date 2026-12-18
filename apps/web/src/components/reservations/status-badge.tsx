import type { ReservationStatus } from '@apex/contracts';
import { STATUS_META, type StatusTone } from '@/lib/reservations/status';
import { cx } from '@/components/ui/cx';

// Classes literais por tom: o Tailwind só gera o que encontra escrito por inteiro.
const TONE_CLASSES: Record<StatusTone, { badge: string; dot: string }> = {
  pending: { badge: 'bg-status-pending-bg text-status-pending-fg', dot: 'bg-status-pending-dot' },
  confirmed: {
    badge: 'bg-status-confirmed-bg text-status-confirmed-fg',
    dot: 'bg-status-confirmed-dot',
  },
  'checked-in': {
    badge: 'bg-status-checked-in-bg text-status-checked-in-fg',
    dot: 'bg-status-checked-in-dot',
  },
  completed: {
    badge: 'bg-status-completed-bg text-status-completed-fg',
    dot: 'bg-status-completed-dot',
  },
  cancelled: {
    badge: 'bg-status-cancelled-bg text-status-cancelled-fg',
    dot: 'bg-status-cancelled-dot',
  },
};

/**
 * Selo de status: ponto + rótulo (nunca só a cor), raio 999, 500.
 * - `sm`: mobile (MobileDetail/MobileList), 12px, ponto 6, 5px 10px.
 * - `md`: tabela da listagem, 13px, ponto 7, 5px 11px.
 * - `lg`: canhoto do Detalhe, 14px, ponto 8, 7px 14px.
 */
const SIZES = {
  sm: { badge: 'gap-1.5 px-2.5 py-[5px] text-xs', dot: 'size-1.5' },
  md: { badge: 'gap-[7px] px-[11px] py-[5px] text-[13px]', dot: 'size-[7px]' },
  lg: { badge: 'gap-2 px-3.5 py-[7px] text-sm', dot: 'size-2' },
} as const;

export function StatusBadge({
  status,
  size = 'md',
  className,
}: {
  status: ReservationStatus;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const { label, tone } = STATUS_META[status];
  return (
    <span
      data-tone={tone}
      className={cx(
        'inline-flex items-center rounded-chip font-medium whitespace-nowrap',
        SIZES[size].badge,
        TONE_CLASSES[tone].badge,
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cx('shrink-0 rounded-full', SIZES[size].dot, TONE_CLASSES[tone].dot)}
      />
      {label}
    </span>
  );
}
