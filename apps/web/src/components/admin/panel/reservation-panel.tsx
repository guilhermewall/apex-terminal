import Link from 'next/link';
import type { ReactNode } from 'react';
import { cx } from '@/components/ui/cx';
import type { PanelVariant, ReservationPanelModel, ReservationSummary } from '@/lib/admin/panel';
import { ACTIONS, actionClasses, DD, DL, DT, SlotTicket, STUB_BODY } from './slot-ticket';

/** Rótulo da ação rápida (AdminSlots.dc.html:196-197). */
export const QUICK_ACTION_LABEL = {
  'check-in': 'Fazer check-in',
  complete: 'Concluir atendimento',
} as const;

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
 * o resumo, a ação rápida ("Fazer check-in" ou "Concluir atendimento") e "Abrir reserva completa".
 * A ação rápida chega na Tarefa 8 por `quickAction`; até lá o botão fica desabilitado. O aviso azul
 * depois de confirmar (:188) também é da Tarefa 8.
 */
export function ReservationPanel({
  model,
  variant,
  quickAction,
}: {
  model: ReservationPanelModel;
  variant: PanelVariant;
  quickAction?: ReactNode;
}) {
  const fallback = model.quickAction && (
    <button
      type="button"
      disabled
      className={actionClasses(
        variant,
        'primary',
        variant === 'aside' ? 'flex-[1_1_140px]' : undefined,
      )}
    >
      {QUICK_ACTION_LABEL[model.quickAction]}
    </button>
  );
  return (
    <SlotTicket header={model.header} variant={variant}>
      <div className={cx(STUB_BODY[variant], RESERVATION_BODY[variant])}>
        <ReservationSummaryList reservation={model.reservation} variant={variant} />
        <div className={ACTIONS[variant]}>
          {quickAction ?? fallback}
          <OpenReservationLink href={model.reservation.href} variant={variant} />
        </div>
      </div>
    </SlotTicket>
  );
}
