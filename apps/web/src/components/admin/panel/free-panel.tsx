import Link from 'next/link';
import { cx } from '@/components/ui/cx';
import { type FreePanelModel, type PanelVariant, selectionKey } from '@/lib/admin/panel';
import { PanelFeedback } from '../panel-feedback';
import { RemoveSlotButton } from '../remove-slot-button';
import { ACTIONS, DD, DL, DT, SlotTicket, STUB_BODY } from './slot-ticket';
import { actionClasses } from './styles';

/**
 * Slot livre (AdminSlots.dc.html:157-170; MobileAdminSlots.dc.html:113-126): Capacidade, Data e
 * "Criado por", "Criar reserva neste horário" (link para a Nova reserva com o slot) e "Remover
 * slot" (Tarefa 8). A falha da remoção aparece entre os dados e os botões, como o `removeErr` do
 * protótipo (:164).
 */
export function FreePanel({ model, variant }: { model: FreePanelModel; variant: PanelVariant }) {
  const aside = variant === 'aside';
  return (
    <SlotTicket header={model.header} variant={variant}>
      <div className={cx(STUB_BODY[variant], aside ? 'gap-[18px]' : 'gap-4')}>
        <dl className={DL[variant]}>
          <div>
            <dt className={DT}>Capacidade</dt>
            <dd className={DD}>{model.capacity}</dd>
          </div>
          <div>
            <dt className={DT}>Data</dt>
            <dd className={DD}>{model.day}</dd>
          </div>
          <div className="col-span-full">
            <dt className={DT}>Criado por</dt>
            <dd className={DD}>{model.createdBy}</dd>
          </div>
        </dl>
        <PanelFeedback
          selectionKey={selectionKey({ kind: 'slot', slotId: model.slotId })}
          variant={variant}
        />
        <div className={ACTIONS[variant]}>
          <Link
            href={model.createReservationHref}
            className={actionClasses(variant, 'primary', aside ? 'flex-[1_1_200px]' : undefined)}
          >
            Criar reserva neste horário
          </Link>
          <RemoveSlotButton model={model} variant={variant} />
        </div>
      </div>
    </SlotTicket>
  );
}
