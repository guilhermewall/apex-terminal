import type { ReservationResponse, Role } from '@apex/contracts';
import { formatRemaining } from '../format/datetime';

const HOUR_MS = 3_600_000;
// ATENÇÃO: espelham CANCELLATION_DEADLINE_MS e CHECK_IN_OPENS_BEFORE_MS de
// apps/api/.../enterprise/entities/reservation.ts, que não estão em @apex/contracts.
// Duplicação consciente: a interface só decide o que mostrar; a API continua sendo a
// fonte da segurança. Mover para contracts remove a duplicação.
const CANCELLATION_DEADLINE_MS = 4 * HOUR_MS;
const CHECK_IN_OPENS_BEFORE_MS = 2 * HOUR_MS;

export interface ActionState {
  visible: boolean;
  enabled: boolean;
  reason?: string;
}

export interface ReservationActions {
  confirm: ActionState;
  checkIn: ActionState;
  complete: ActionState;
  cancel: ActionState;
}

const HIDDEN: ActionState = { visible: false, enabled: false };
const ENABLED: ActionState = { visible: true, enabled: true };
const blocked = (reason: string): ActionState => ({ visible: true, enabled: false, reason });

export function reservationActions(input: {
  role: Role;
  reservation: Pick<ReservationResponse, 'status' | 'isExpired' | 'slot'>;
  now: Date;
}): ReservationActions {
  const { role, reservation, now } = input;
  const none: ReservationActions = {
    confirm: HIDDEN,
    checkIn: HIDDEN,
    complete: HIDDEN,
    cancel: HIDDEN,
  };
  if (role === 'VIEWER') return none;

  const t = now.getTime();
  const startsAt = new Date(reservation.slot.startsAt).getTime();
  const endsAt = new Date(reservation.slot.endsAt).getTime();

  switch (reservation.status) {
    case 'PENDING':
      return {
        ...none,
        confirm: reservation.isExpired ? HIDDEN : ENABLED,
        cancel: cancelState(t, startsAt),
      };
    case 'CONFIRMED':
      return {
        ...none,
        checkIn: checkInState(t, startsAt, endsAt),
        cancel: cancelState(t, startsAt),
      };
    case 'CHECKED_IN':
      return {
        ...none,
        complete:
          t >= startsAt
            ? ENABLED
            : blocked('A conclusão só é possível depois do início do horário.'),
      };
    default:
      return none;
  }
}

function checkInState(t: number, startsAt: number, endsAt: number): ActionState {
  if (t < startsAt - CHECK_IN_OPENS_BEFORE_MS)
    return blocked('O check-in abre 2 h antes do início.');
  if (t >= endsAt) return blocked('O check-in fechou: o horário já terminou.');
  return ENABLED;
}

function cancelState(t: number, startsAt: number): ActionState {
  if (t <= startsAt - CANCELLATION_DEADLINE_MS) return ENABLED;
  if (t >= startsAt) return blocked('Cancelamento fechado: o horário já começou.');
  return blocked(
    `Cancelamento fechado: faltam menos de 4 h para o início (faltam ${formatRemaining(startsAt - t)}).`,
  );
}
