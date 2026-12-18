import type { ReactNode } from 'react';
import { cx } from './cx';

/**
 * Chip do protótipo, raio 999.
 * - `tint`: fundo #EAF0FA, navy, 13px (MobileNew: capacidade e data; horários livres).
 * - `photo`: branco sobre a foto, navy, 12px 500, sombra leve (cards da Nova reserva).
 */
export function Chip({
  variant = 'tint',
  icon,
  className,
  children,
}: {
  variant?: 'tint' | 'photo';
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-chip text-navy',
        variant === 'tint'
          ? 'gap-1.5 bg-tint px-2.5 py-1.5 text-[13px]'
          : 'gap-[5px] bg-surface px-[9px] py-[5px] text-xs font-medium shadow-chip',
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
