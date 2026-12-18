import Link from 'next/link';
import type { ReactNode } from 'react';
import { cx } from '@/components/ui/cx';
import type { FreePanelModel, PanelVariant } from '@/lib/admin/panel';
import { ACTIONS, actionClasses, DD, DL, DT, SlotTicket, STUB_BODY } from './slot-ticket';

/**
 * Slot livre (AdminSlots.dc.html:157-170; MobileAdminSlots.dc.html:113-126): Capacidade, Data e
 * "Criado por", "Criar reserva neste horário" (link para a Nova reserva com o slot) e "Remover
 * slot". A remoção chega na Tarefa 8 por `removeAction`; até lá o botão fica desabilitado (nada
 * aqui finge funcionar). O banner de falha da remoção (:164) também é da Tarefa 8.
 */
export function FreePanel({
  model,
  variant,
  removeAction,
}: {
  model: FreePanelModel;
  variant: PanelVariant;
  removeAction?: ReactNode;
}) {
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
        <div className={ACTIONS[variant]}>
          <Link
            href={model.createReservationHref}
            className={actionClasses(variant, 'primary', aside ? 'flex-[1_1_200px]' : undefined)}
          >
            Criar reserva neste horário
          </Link>
          {removeAction ?? (
            <button
              type="button"
              disabled
              className={actionClasses(variant, 'danger', aside ? 'flex-[1_1_120px]' : undefined)}
            >
              Remover slot
            </button>
          )}
        </div>
      </div>
    </SlotTicket>
  );
}
