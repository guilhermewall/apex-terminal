import { cx } from '@/components/ui/cx';
import type { PanelVariant } from '@/lib/admin/panel';
import { noticeId } from './styles';

const TONE = {
  /** "Slot das … removido …" (AdminSlots.dc.html:129; Mobile :84): verde. */
  success: 'bg-status-checked-in-bg text-status-checked-in-fg',
  /** "Reserva … confirmada." (AdminSlots.dc.html:188; Mobile :144): azul, 1.45. */
  info: 'bg-status-confirmed-bg text-status-confirmed-fg leading-[1.45]',
} as const;

/**
 * Aviso de sucesso de uma mutação do painel, que veio pela URL (`?note=`): 10px 14px, 14px, raio
 * 10 no card e 12 na folha, `role="status"`. Focável por programa: o foco vai para ele depois da
 * mutação (`PanelFocus`).
 */
export function PanelNotice({
  tone,
  variant,
  children,
}: {
  tone: keyof typeof TONE;
  variant: PanelVariant;
  children: string;
}) {
  return (
    <p
      id={noticeId(variant)}
      role="status"
      tabIndex={-1}
      className={cx(
        'm-0 px-3.5 py-2.5 text-sm outline-none',
        variant === 'aside' ? 'rounded-input' : 'rounded-input-mobile',
        TONE[tone],
      )}
    >
      {children}
    </p>
  );
}
