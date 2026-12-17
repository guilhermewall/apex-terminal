import { ReservationStatusChangedEvent } from './reservation-status-changed.event';

export class ReservationCancelled extends ReservationStatusChangedEvent {
  readonly name = 'reservation.cancelled';
}
