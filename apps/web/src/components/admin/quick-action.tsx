'use client';

import { reservationStepEndpoint } from '@/lib/admin/mutation-endpoints';
import { type PanelVariant, type ReservationPanelModel, selectionKey } from '@/lib/admin/panel';
import { actionClasses, QUICK_ACTION_LABEL } from './panel/styles';
import { usePanelMutation } from './panel-feedback';

/**
 * Ação rápida da reserva no painel (AdminSlots.dc.html:196-197; Mobile :152-153): "Fazer
 * check-in" na confirmada, "Concluir atendimento" no check-in feito. O estado novo chega com a
 * revalidação (o painel relido); a recusa da API vira o banner do painel.
 */
export function QuickAction({
  model,
  variant,
}: {
  model: ReservationPanelModel & { quickAction: 'check-in' | 'complete' };
  variant: PanelVariant;
}) {
  const key = selectionKey({ kind: 'slot', slotId: model.slotId });
  const { onSubmit, disabled } = usePanelMutation(
    key,
    reservationStepEndpoint(model.reservation.id, model.quickAction),
  );
  return (
    <form onSubmit={onSubmit} className="contents">
      <input type="hidden" name="date" value={model.date} />
      <input type="hidden" name="slotId" value={model.slotId} />
      <input type="hidden" name="reservationId" value={model.reservation.id} />
      <button
        type="submit"
        disabled={disabled}
        className={actionClasses(
          variant,
          'primary',
          variant === 'aside' ? 'flex-[1_1_140px]' : undefined,
        )}
      >
        {QUICK_ACTION_LABEL[model.quickAction]}
      </button>
    </form>
  );
}
