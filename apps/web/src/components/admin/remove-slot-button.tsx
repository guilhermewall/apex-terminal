'use client';

import { removeSlotEndpoint } from '@/lib/admin/mutation-endpoints';
import { type FreePanelModel, type PanelVariant, selectionKey } from '@/lib/admin/panel';
import { actionClasses } from './panel/styles';
import { usePanelMutation } from './panel-feedback';

/**
 * "Remover slot" do slot livre (AdminSlots.dc.html:167; MobileAdminSlots.dc.html:123): botão de
 * perigo num <form> com o slot, o dia, o recurso e o horário escondidos (o painel volta ao novo
 * slot com eles, e a nota verde). A falha aparece no `PanelFeedback` acima dos botões (:164).
 */
export function RemoveSlotButton({
  model,
  variant,
}: {
  model: FreePanelModel;
  variant: PanelVariant;
}) {
  const key = selectionKey({ kind: 'slot', slotId: model.slotId });
  const { onSubmit, disabled } = usePanelMutation(key, removeSlotEndpoint(model.slotId));
  return (
    // `contents`: o botão continua item da linha de ações (flex 1 1 120px no card).
    <form onSubmit={onSubmit} className="contents">
      <input type="hidden" name="date" value={model.date} />
      <input type="hidden" name="slotId" value={model.slotId} />
      <input type="hidden" name="resourceId" value={model.resourceId} />
      <input type="hidden" name="start" value={model.header.start} />
      <input type="hidden" name="end" value={model.header.end} />
      <button
        type="submit"
        disabled={disabled}
        className={actionClasses(
          variant,
          'danger',
          variant === 'aside' ? 'flex-[1_1_120px]' : undefined,
        )}
      >
        Remover slot
      </button>
    </form>
  );
}
