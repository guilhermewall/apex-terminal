import { ReservationStatusChangedEvent } from './reservation-status-changed.event';

export class ReservationCheckedIn extends ReservationStatusChangedEvent {
  readonly name = 'reservation.checked_in';
}
