'use client';

import { reservationStepEndpoint } from '@/lib/admin/mutation-endpoints';
import {
  type PanelVariant,
  type PendingPanelModel,
  type PendingRequest,
  selectionKey,
} from '@/lib/admin/panel';
import { confirmAria, confirmClasses } from './panel/styles';
import { usePanelMutation } from './panel-feedback';

/**
 * "Confirmar" de um pedido do slot pendente (AdminSlots.dc.html:179; Mobile :135). Sucesso: o
 * painel vira a reserva com o aviso azul (redirect da action). Pedido já resolvido por outra
 * pessoa: o banner do mapeamento comum no painel relido. Enquanto um confirma, os outros travam.
 */
export function ConfirmRequestButton({
  model,
  request,
  variant,
}: {
  model: Pick<PendingPanelModel, 'slotId' | 'date'>;
  request: PendingRequest;
  variant: PanelVariant;
}) {
  const key = selectionKey({ kind: 'slot', slotId: model.slotId });
  const { onSubmit, disabled } = usePanelMutation(
    key,
    reservationStepEndpoint(request.id, 'confirm'),
  );
  return (
    <form onSubmit={onSubmit} className="contents">
      <input type="hidden" name="date" value={model.date} />
      <input type="hidden" name="slotId" value={model.slotId} />
      <input type="hidden" name="reservationId" value={request.id} />
      <button
        type="submit"
        disabled={disabled}
        aria-label={confirmAria(request)}
        className={confirmClasses(variant)}
      >
        Confirmar
      </button>
    </form>
  );
}
