import { STATUS_BADGE_CLASS } from '@/components/reservations/status-badge';
import type { BoardTone } from '@/lib/admin/board';

/**
 * Cores do mapa por tom, do `ST` do protótipo (AdminSlots.dc.html:247-254). Classes literais: o
 * Tailwind só gera o que encontra escrito por inteiro.
 * - `block`: bloco na trilha, faixa do cartão e mini trilha do celular (`ST[...].block`);
 * - `badge`: selo da lista (`ST[...].bg/fg`), o mesmo fundo e texto do StatusBadge, sem ponto.
 */
export const BOARD_TONE_CLASS: Record<BoardTone, { block: string; badge: string }> = {
  free: { block: 'border-slot-free-border bg-tint text-navy', badge: 'bg-tint text-navy' },
  pending: {
    block: 'border-status-pending-dot bg-slot-pending-bg text-status-pending-fg',
    badge: STATUS_BADGE_CLASS.pending,
  },
  confirmed: { block: 'border-navy bg-navy text-white', badge: STATUS_BADGE_CLASS.confirmed },
  'checked-in': {
    block: 'border-status-checked-in-dot bg-status-checked-in-dot text-white',
    badge: STATUS_BADGE_CLASS['checked-in'],
  },
  completed: {
    block: 'border-ink-disabled bg-slot-completed-bg text-ink-tertiary',
    badge: STATUS_BADGE_CLASS.completed,
  },
  cancelled: {
    block: 'slot-stripes border-dashed border-error-border text-status-cancelled-fg',
    badge: STATUS_BADGE_CLASS.cancelled,
  },
};
