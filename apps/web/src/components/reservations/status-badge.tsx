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

/** Fundo e texto de cada status (selos sem ponto, como os da lista do admin de slots). */
export const STATUS_BADGE_CLASS: Record<StatusTone, string> = {
  pending: TONE_CLASSES.pending.badge,
  confirmed: TONE_CLASSES.confirmed.badge,
  'checked-in': TONE_CLASSES['checked-in'].badge,
  completed: TONE_CLASSES.completed.badge,
  cancelled: TONE_CLASSES.cancelled.badge,
};

/** Ponto de cada status (também nas abas de filtro da listagem). */
export const STATUS_DOT_CLASS: Record<StatusTone, string> = {
  pending: TONE_CLASSES.pending.dot,
  confirmed: TONE_CLASSES.confirmed.dot,
  'checked-in': TONE_CLASSES['checked-in'].dot,
  completed: TONE_CLASSES.completed.dot,
  cancelled: TONE_CLASSES.cancelled.dot,
};

/**
 * Selo de status: ponto + rótulo (nunca só a cor), raio 999, 500.
 * - `xs`: cartão da listagem no celular (MobileList.dc.html:95-96), 12px, ponto 6, 4px 10px, altura
 *   de linha normal.
 * - `sm`: mobile (MobileDetail), 12px, ponto 6, 5px 10px.
 * - `md`: tabela da listagem, 13px, ponto 7, 5px 11px.
 * - `lg`: canhoto do Detalhe, 14px, ponto 8, 7px 14px.
 */
const SIZES = {
  xs: { badge: 'gap-1.5 px-2.5 py-1 text-[12px] leading-[normal]', dot: 'size-1.5' },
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
