import { ReservationStatusChangedEvent } from './reservation-status-changed.event';

export class ReservationConfirmed extends ReservationStatusChangedEvent {
  readonly name = 'reservation.confirmed';
}
