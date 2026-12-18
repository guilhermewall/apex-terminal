import Link from 'next/link';
import { cx } from '@/components/ui/cx';
import {
  type PanelVariant,
  type ReservationPanelModel,
  type ReservationSummary,
  selectionKey,
} from '@/lib/admin/panel';
import { PanelFeedback } from '../panel-feedback';
import { QuickAction } from '../quick-action';
import { PanelNotice } from './panel-notice';
import { ACTIONS, DD, DL, DT, SlotTicket, STUB_BODY } from './slot-ticket';
import { actionClasses } from './styles';

/** Resumo da reserva (AdminSlots.dc.html:189-193): Passageiro principal, Pessoas e Código. */
export function ReservationSummaryList({
  reservation,
  variant,
}: {
  reservation: ReservationSummary;
  variant: PanelVariant;
}) {
  return (
    <dl className={DL[variant]}>
      <div className="col-span-full">
        <dt className={DT}>Passageiro principal</dt>
        <dd className={cx(DD, 'font-semibold')}>{reservation.passengerName}</dd>
      </div>
      <div>
        <dt className={DT}>Pessoas</dt>
        <dd className={DD}>{reservation.pax}</dd>
      </div>
      <div>
        <dt className={DT}>Código</dt>
        <dd className={cx(DD, 'font-mono')}>{reservation.code}</dd>
      </div>
    </dl>
  );
}

/** "Abrir reserva completa" (secundária; :198), comum aos painéis com reserva. */
export function OpenReservationLink({ href, variant }: { href: string; variant: PanelVariant }) {
  return (
    <Link
      href={href}
      className={actionClasses(
        variant,
        'secondary',
        variant === 'aside' ? 'flex-[1_1_180px]' : undefined,
      )}
    >
      Abrir reserva completa
    </Link>
  );
}

/** Corpo dos painéis com reserva: 18 entre blocos no card, 16 na folha (:187; Mobile :143). */
export const RESERVATION_BODY: Record<PanelVariant, string> = {
  aside: 'gap-[18px]',
  sheet: 'gap-4',
};

/**
 * Confirmada ou check-in feito (AdminSlots.dc.html:186-201; MobileAdminSlots.dc.html:142-157):
 * o aviso azul depois de confirmar pelo painel (:188), o resumo, a ação rápida ("Fazer check-in"
 * ou "Concluir atendimento", Tarefa 8) e "Abrir reserva completa". A recusa da API aparece no
 * mesmo lugar do aviso.
 */
export function ReservationPanel({
  model,
  variant,
}: {
  model: ReservationPanelModel;
  variant: PanelVariant;
}) {
  const { quickAction } = model;
  return (
    <SlotTicket header={model.header} variant={variant}>
      <div className={cx(STUB_BODY[variant], RESERVATION_BODY[variant])}>
        {model.notice && (
          <PanelNotice tone="info" variant={variant}>
            {model.notice}
          </PanelNotice>
        )}
        <PanelFeedback
          selectionKey={selectionKey({ kind: 'slot', slotId: model.slotId })}
          variant={variant}
        />
        <ReservationSummaryList reservation={model.reservation} variant={variant} />
        <div className={ACTIONS[variant]}>
          {quickAction && <QuickAction model={{ ...model, quickAction }} variant={variant} />}
          <OpenReservationLink href={model.reservation.href} variant={variant} />
        </div>
      </div>
    </SlotTicket>
  );
}
