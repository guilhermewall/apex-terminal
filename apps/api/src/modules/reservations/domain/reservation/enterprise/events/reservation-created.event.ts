import { ReservationStatusChangedEvent } from './reservation-status-changed.event';

export class ReservationCreated extends ReservationStatusChangedEvent {
  readonly name = 'reservation.created';
}
