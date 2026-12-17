import { type Either, left, right } from '@/core/either';
import type { ForbiddenActionError } from '@/core/errors/forbidden-action.error';
import type { DomainEvents } from '@/core/events/domain-events';
import type { DateProvider } from '@/core/ports/date-provider';
import type { TransactionManager } from '@/core/ports/transaction-manager';
import type { Actor } from '@/core/types/actor';
import type { SlotsRepository } from '@/modules/slots/domain/slot/application/repositories/slots.repository';
import type { SlotNotFoundError } from '@/modules/slots/domain/slot/application/use-cases/errors/slot-not-found.error';
import type { CancellationWindowClosedError } from '../../enterprise/entities/errors/cancellation-window-closed.error';
import type { InvalidStatusTransitionError } from '../../enterprise/entities/errors/invalid-status-transition.error';
import type { ReservationImmutableError } from '../../enterprise/entities/errors/reservation-immutable.error';
import type { Reservation } from '../../enterprise/entities/reservation';
import type { ReservationsRepository } from '../repositories/reservations.repository';
import { assertStaff } from './assert-staff';
import type { ReservationNotFoundError } from './errors/reservation-not-found.error';
import { loadReservationContext } from './load-reservation-context';

export interface CancelReservationInput {
  actor: Actor;
  reservationId: string;
  /** Motivo opcional; em branco vira null. */
  reason: string | null;
}

type CancelFailure =
  | ForbiddenActionError
  | ReservationNotFoundError
  | SlotNotFoundError
  | ReservationImmutableError
  | InvalidStatusTransitionError
  | CancellationWindowClosedError;

export type CancelReservationOutput = Either<CancelFailure, { reservation: Reservation }>;

export class CancelReservationUseCase {
  constructor(
    private readonly reservations: ReservationsRepository,
    private readonly slots: SlotsRepository,
    private readonly transactions: TransactionManager,
    private readonly domainEvents: DomainEvents,
    private readonly dates: DateProvider,
  ) {}

  async execute(input: CancelReservationInput): Promise<CancelReservationOutput> {
    const staff = assertStaff(input.actor);
    if (staff.isLeft()) return left(staff.value);

    const outcome = await this.transactions.run<
      Either<Exclude<CancelFailure, ForbiddenActionError>, { reservation: Reservation }>
    >(async () => {
      const context = await loadReservationContext(
        this.reservations,
        this.slots,
        input.reservationId,
      );
      if (context.isLeft()) return left(context.value);
      const { reservation, slot } = context.value;

      const result = reservation.cancel(
        input.actor,
        this.dates.now(),
        slot.window.startsAt,
        input.reason?.trim() || null,
      );
      if (result.isLeft()) return left(result.value);

      await this.reservations.save(reservation);
      return right({ reservation });
    });

    if (outcome.isLeft()) return left(outcome.value);
    await this.domainEvents.dispatch(outcome.value.reservation, 'post-commit');
    return right({ reservation: outcome.value.reservation });
  }
}
