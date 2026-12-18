import { cx } from '@/components/ui/cx';
import type { PanelVariant, ReadOnlyPanelModel } from '@/lib/admin/panel';
import { OpenReservationLink, RESERVATION_BODY, ReservationSummaryList } from './reservation-panel';
import { ACTIONS, SlotTicket, STUB_BODY } from './slot-ticket';

/**
 * Concluída ou cancelada (AdminSlots.dc.html:186-201 com `roNote`, :315): o mesmo resumo, a nota
 * cinza ("Atendimento concluído. Esta reserva não aceita mais mudanças." ou "Reserva cancelada. O
 * horário volta a aceitar pedidos.") e só "Abrir reserva completa".
 */
export function ReadOnlyPanel({
  model,
  variant,
}: {
  model: ReadOnlyPanelModel;
  variant: PanelVariant;
}) {
  return (
    <SlotTicket header={model.header} variant={variant}>
      <div className={cx(STUB_BODY[variant], RESERVATION_BODY[variant])}>
        <ReservationSummaryList reservation={model.reservation} variant={variant} />
        <p className="m-0 text-sm leading-[1.45] text-ink-secondary">{model.note}</p>
        <div className={ACTIONS[variant]}>
          <OpenReservationLink href={model.reservation.href} variant={variant} />
        </div>
      </div>
    </SlotTicket>
  );
}
