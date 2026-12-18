import type { ReservationStatus } from '@apex/contracts';

/** Sufixo dos tokens `--color-status-<tone>-{bg,fg,dot}` de globals.css. */
export type StatusTone = 'pending' | 'confirmed' | 'checked-in' | 'completed' | 'cancelled';

export const STATUS_META: Record<ReservationStatus, { label: string; tone: StatusTone }> = {
  PENDING: { label: 'Pendente', tone: 'pending' },
  CONFIRMED: { label: 'Confirmada', tone: 'confirmed' },
  CHECKED_IN: { label: 'Check-in feito', tone: 'checked-in' },
  COMPLETED: { label: 'Concluída', tone: 'completed' },
  CANCELLED: { label: 'Cancelada', tone: 'cancelled' },
};
