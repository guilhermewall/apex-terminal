import { type Either, left, right } from '@/core/either';
import type { ForbiddenActionError } from '@/core/errors/forbidden-action.error';
import type { DomainEvents } from '@/core/events/domain-events';
import type { DateProvider } from '@/core/ports/date-provider';
import type { TransactionManager } from '@/core/ports/transaction-manager';
import type { Actor } from '@/core/types/actor';
import type { SlotsRepository } from '@/modules/slots/domain/slot/application/repositories/slots.repository';
import type { SlotNotFoundError } from '@/modules/slots/domain/slot/application/use-cases/errors/slot-not-found.error';
import type { InvalidStatusTransitionError } from '../../enterprise/entities/errors/invalid-status-transition.error';
import type { ReservationImmutableError } from '../../enterprise/entities/errors/reservation-immutable.error';
import type { SlotAlreadyStartedError } from '../../enterprise/entities/errors/slot-already-started.error';
import type { Reservation } from '../../enterprise/entities/reservation';
import type { ReservationsRepository } from '../repositories/reservations.repository';
import { assertStaff } from './assert-staff';
import type { ReservationNotFoundError } from './errors/reservation-not-found.error';
import { SlotAlreadyBookedError } from './errors/slot-already-booked.error';
import { loadReservationContext } from './load-reservation-context';

export interface ConfirmReservationInput {
  actor: Actor;
  reservationId: string;
}

type ConfirmFailure =
  | ForbiddenActionError
  | ReservationNotFoundError
  | SlotNotFoundError
  | SlotAlreadyStartedError
  | SlotAlreadyBookedError
  | ReservationImmutableError
  | InvalidStatusTransitionError;

export type ConfirmReservationOutput = Either<
  ConfirmFailure,
  { reservation: Reservation; rejectedCount: number }
>;

type Outcome = Either<
  Exclude<ConfirmFailure, ForbiddenActionError>,
  { reservation: Reservation; rejected: Reservation[] }
>;

export class ConfirmReservationUseCase {
  constructor(
    private readonly reservations: ReservationsRepository,
    private readonly slots: SlotsRepository,
    private readonly transactions: TransactionManager,
    private readonly domainEvents: DomainEvents,
    private readonly dates: DateProvider,
  ) {}

  async execute(input: ConfirmReservationInput): Promise<ConfirmReservationOutput> {
    const staff = assertStaff(input.actor);
    if (staff.isLeft()) return left(staff.value);

    // O try/catch fica FORA do `run`: a violação de R1 aborta a transação do Postgres, que precisa
    // desfazer (erro lançado) antes de virarmos o left (contrato do TransactionManager).
    let outcome: Outcome;
    try {
      outcome = await this.transactions.run<Outcome>(async () => {
        const context = await loadReservationContext(
          this.reservations,
          this.slots,
          input.reservationId,
        );
        if (context.isLeft()) return left(context.value);
        const { reservation, slot } = context.value;
        const now = this.dates.now();

        // R12: quem perdeu a disputa encontra a própria reserva já cancelada pelo sistema. Para o
        // agente, a verdade é "o horário foi tomado" (409), não "transição inválida" (422).
        if (reservation.wasCancelledByConflict) return left(new SlotAlreadyBookedError());

        // R1: checagem amigável antes de mutar (o left não deixa rastro); o índice único do banco
        // é a garantia contra a corrida.
        if (await this.reservations.hasOccupying(reservation.slotId, reservation.id.toString())) {
          return left(new SlotAlreadyBookedError());
        }

        const confirmed = reservation.confirm(input.actor, now, slot.window.startsAt);
        if (confirmed.isLeft()) return left(confirmed.value);

        await this.reservations.save(reservation);

        // R12: os demais pedidos PENDING do slot caem na mesma transação do vencedor.
        const rejected: Reservation[] = [];
        const competitors = await this.reservations.findPendingBySlot(reservation.slotId);
        for (const competitor of competitors) {
          if (competitor.id.equals(reservation.id)) continue;
          const cancelled = competitor.cancelDueToConflict(reservation.code.value, now);
          if (cancelled.isLeft()) throw cancelled.value;
          await this.reservations.save(competitor);
          rejected.push(competitor);
        }
        return right({ reservation, rejected });
      });
    } catch (error) {
      if (error instanceof SlotAlreadyBookedError) return left(error);
      throw error;
    }

    if (outcome.isLeft()) return left(outcome.value);
    const { reservation, rejected } = outcome.value;
    for (const touched of [reservation, ...rejected]) {
      await this.domainEvents.dispatch(touched, 'post-commit');
    }
    return right({ reservation, rejectedCount: rejected.length });
  }
}
