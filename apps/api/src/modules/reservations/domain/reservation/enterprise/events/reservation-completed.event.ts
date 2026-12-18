import { ReservationStatusChangedEvent } from './reservation-status-changed.event';

export class ReservationCompleted extends ReservationStatusChangedEvent {
  readonly name = 'reservation.completed';
}
