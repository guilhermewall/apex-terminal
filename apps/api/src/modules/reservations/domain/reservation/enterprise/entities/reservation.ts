import type { CancellationCause, ReservationStatus } from '@apex/contracts';
import { AggregateRoot } from '@/core/entities/aggregate-root';
import type { UniqueEntityId } from '@/core/entities/unique-entity-id';
import { type Either, left, right } from '@/core/either';
import type { Actor } from '@/core/types/actor';
import { ReservationCancelled } from '../events/reservation-cancelled.event';
import { ReservationCheckedIn } from '../events/reservation-checked-in.event';
import { ReservationCompleted } from '../events/reservation-completed.event';
import { ReservationConfirmed } from '../events/reservation-confirmed.event';
import { ReservationCreated } from '../events/reservation-created.event';
import type {
  ReservationStatusChangedEvent,
  ReservationStatusChangedInput,
} from '../events/reservation-status-changed.event';
import { CancellationWindowClosedError } from './errors/cancellation-window-closed.error';
import { CheckInWindowError } from './errors/check-in-window.error';
import { InvalidStatusTransitionError } from './errors/invalid-status-transition.error';
import { ReservationImmutableError } from './errors/reservation-immutable.error';
import { ReservationNotStartedError } from './errors/reservation-not-started.error';
import { SlotAlreadyStartedError } from './errors/slot-already-started.error';
import type { Passenger } from './passenger';
import type { PartySize } from './value-objects/party-size';
import type { ReservationCode } from './value-objects/reservation-code';

const HOUR_MS = 3_600_000;
/** R2: cancelamento só até 4h antes do início (limite inclusivo). */
export const CANCELLATION_DEADLINE_MS = 4 * HOUR_MS;
/** Check-in abre 2h antes do início (limite inclusivo) e fecha no fim do slot (exclusivo). */
export const CHECK_IN_OPENS_BEFORE_MS = 2 * HOUR_MS;

export interface ReservationProps {
  code: ReservationCode;
  slotId: string;
  passenger: Passenger;
  partySize: PartySize | null;
  status: ReservationStatus;
  notes: string | null;
  createdBy: string;
  confirmedBy: string | null;
  checkedInBy: string | null;
  completedBy: string | null;
  cancelledBy: string | null;
  cancellationReason: string | null;
  cancellationCause: CancellationCause | null;
  createdAt: Date;
  updatedAt: Date;
  confirmedAt: Date | null;
  checkedInAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
}

type Immutable = ReservationImmutableError;
type BadStatus = InvalidStatusTransitionError;

const EVENT_BY_STATUS: Record<
  Exclude<ReservationStatus, 'PENDING'>,
  new (input: ReservationStatusChangedInput) => ReservationStatusChangedEvent
> = {
  CONFIRMED: ReservationConfirmed,
  CHECKED_IN: ReservationCheckedIn,
  COMPLETED: ReservationCompleted,
  CANCELLED: ReservationCancelled,
};

const copy = (d: Date): Date => new Date(d);
const copyOrNull = (d: Date | null): Date | null => (d ? new Date(d) : null);

/**
 * Agregado de reserva: dono da máquina de estados PENDING → CONFIRMED → CHECKED_IN → COMPLETED
 * (ou CANCELLED). Toda transição valida primeiro (imutabilidade, status de origem, regra de tempo)
 * e só então muta, de modo que uma falha nunca deixa o agregado pela metade nem emite evento.
 *
 * Os métodos recebem `actor` apenas para registrar quem agiu; a autorização por papel é
 * responsabilidade dos casos de uso.
 */
export class Reservation extends AggregateRoot<ReservationProps> {
  static create(
    input: {
      code: ReservationCode;
      slotId: string;
      passenger: Passenger;
      partySize: PartySize | null;
      notes: string | null;
      createdBy: string;
    },
    now: Date,
    /** Opcional: o seed fixa o id para o banco demonstrável ser reproduzível. */
    id?: UniqueEntityId,
  ): Reservation {
    const reservation = new Reservation(
      {
        ...input,
        status: 'PENDING',
        confirmedBy: null,
        checkedInBy: null,
        completedBy: null,
        cancelledBy: null,
        cancellationReason: null,
        cancellationCause: null,
        createdAt: copy(now),
        updatedAt: copy(now),
        confirmedAt: null,
        checkedInAt: null,
        completedAt: null,
        cancelledAt: null,
      },
      id,
    );
    reservation.addDomainEvent(
      new ReservationCreated(reservation.eventBase(null, 'PENDING', input.createdBy, null, now)),
    );
    return reservation;
  }

  /** Reidratação a partir da persistência: não registra eventos. */
  static restore(props: ReservationProps, id?: UniqueEntityId): Reservation {
    return new Reservation(
      {
        ...props,
        createdAt: copy(props.createdAt),
        updatedAt: copy(props.updatedAt),
        confirmedAt: copyOrNull(props.confirmedAt),
        checkedInAt: copyOrNull(props.checkedInAt),
        completedAt: copyOrNull(props.completedAt),
        cancelledAt: copyOrNull(props.cancelledAt),
      },
      id,
    );
  }

  confirm(
    actor: Actor,
    now: Date,
    slotStartsAt: Date,
  ): Either<Immutable | BadStatus | SlotAlreadyStartedError, void> {
    const invalid = this.checkSource('CONFIRMED', ['PENDING']);
    if (invalid) return left(invalid);
    if (now.getTime() >= slotStartsAt.getTime()) return left(new SlotAlreadyStartedError());

    this.apply('CONFIRMED', actor.userId, null, now);
    return right(undefined);
  }

  checkIn(
    actor: Actor,
    now: Date,
    slot: { startsAt: Date; endsAt: Date },
  ): Either<Immutable | BadStatus | CheckInWindowError, void> {
    const invalid = this.checkSource('CHECKED_IN', ['CONFIRMED']);
    if (invalid) return left(invalid);
    const opensAt = slot.startsAt.getTime() - CHECK_IN_OPENS_BEFORE_MS;
    if (now.getTime() < opensAt || now.getTime() >= slot.endsAt.getTime()) {
      return left(new CheckInWindowError());
    }

    this.apply('CHECKED_IN', actor.userId, null, now);
    return right(undefined);
  }

  complete(
    actor: Actor,
    now: Date,
    slotStartsAt: Date,
  ): Either<Immutable | BadStatus | ReservationNotStartedError, void> {
    const invalid = this.checkSource('COMPLETED', ['CHECKED_IN']);
    if (invalid) return left(invalid);
    if (now.getTime() < slotStartsAt.getTime()) return left(new ReservationNotStartedError());

    this.apply('COMPLETED', actor.userId, null, now);
    return right(undefined);
  }

  cancel(
    actor: Actor,
    now: Date,
    slotStartsAt: Date,
    reason: string | null,
  ): Either<Immutable | BadStatus | CancellationWindowClosedError, void> {
    const invalid = this.checkSource('CANCELLED', ['PENDING', 'CONFIRMED']);
    if (invalid) return left(invalid);
    if (now.getTime() > slotStartsAt.getTime() - CANCELLATION_DEADLINE_MS) {
      return left(new CancellationWindowClosedError());
    }

    this.apply('CANCELLED', actor.userId, reason, now, 'USER');
    return right(undefined);
  }

  /**
   * R12: quando outra reserva do mesmo slot é confirmada, as PENDING concorrentes caem.
   * É uma ação do sistema: não tem ator e a janela de 4h não se aplica.
   */
  cancelDueToConflict(winnerCode: string, now: Date): Either<Immutable | BadStatus, void> {
    const invalid = this.checkSource('CANCELLED', ['PENDING']);
    if (invalid) return left(invalid);

    this.apply(
      'CANCELLED',
      null,
      `Conflito: slot confirmado para ${winnerCode}`,
      now,
      'SLOT_CONFLICT',
    );
    return right(undefined);
  }

  /** Cancelada por R12 (outra reserva ficou com o slot). Lê a causa gravada, nunca infere do ator. */
  get wasCancelledByConflict(): boolean {
    return this.props.status === 'CANCELLED' && this.props.cancellationCause === 'SLOT_CONFLICT';
  }

  get cancellationCause(): CancellationCause | null {
    return this.props.cancellationCause;
  }

  /** PENDING cujo slot já começou: nunca foi confirmada a tempo. */
  isExpired(now: Date, slotStartsAt: Date): boolean {
    return this.props.status === 'PENDING' && now.getTime() >= slotStartsAt.getTime();
  }

  /** Única porta de mutação do ciclo de vida: status, carimbo (*By/*At), updatedAt e um evento. */
  private apply(
    to: Exclude<ReservationStatus, 'PENDING'>,
    actorId: string | null,
    reason: string | null,
    now: Date,
    cause?: CancellationCause,
  ): void {
    const from = this.props.status;
    this.props.status = to;
    switch (to) {
      case 'CONFIRMED':
        this.props.confirmedBy = actorId;
        this.props.confirmedAt = copy(now);
        break;
      case 'CHECKED_IN':
        this.props.checkedInBy = actorId;
        this.props.checkedInAt = copy(now);
        break;
      case 'COMPLETED':
        this.props.completedBy = actorId;
        this.props.completedAt = copy(now);
        break;
      case 'CANCELLED':
        this.props.cancelledBy = actorId;
        this.props.cancelledAt = copy(now);
        this.props.cancellationReason = reason;
        this.props.cancellationCause = cause ?? null;
        break;
    }
    this.props.updatedAt = copy(now);
    this.addDomainEvent(
      new EVENT_BY_STATUS[to]({
        ...this.eventBase(from, to, actorId, reason, now),
        ...(cause === 'SLOT_CONFLICT' ? { cause } : {}),
      }),
    );
  }

  /** Imutabilidade primeiro, depois status de origem; devolve o erro ou `null` se pode seguir. */
  private checkSource(
    to: ReservationStatus,
    allowedFrom: ReservationStatus[],
  ): Immutable | BadStatus | null {
    const { status } = this.props;
    if (status === 'COMPLETED' || status === 'CANCELLED')
      return new ReservationImmutableError(status);
    if (!allowedFrom.includes(status)) return new InvalidStatusTransitionError(status, to);
    return null;
  }

  private eventBase(
    from: ReservationStatus | null,
    to: ReservationStatus,
    actorId: string | null,
    reason: string | null,
    now: Date,
  ): ReservationStatusChangedInput {
    return {
      reservationId: this.id.toString(),
      code: this.props.code.value,
      slotId: this.props.slotId,
      fromStatus: from,
      toStatus: to,
      actorId,
      reason,
      occurredAt: now,
    };
  }

  get code(): ReservationCode {
    return this.props.code;
  }
  get slotId(): string {
    return this.props.slotId;
  }
  get passenger(): Passenger {
    return this.props.passenger;
  }
  get partySize(): PartySize | null {
    return this.props.partySize;
  }
  get status(): ReservationStatus {
    return this.props.status;
  }
  get notes(): string | null {
    return this.props.notes;
  }
  get createdBy(): string {
    return this.props.createdBy;
  }
  get confirmedBy(): string | null {
    return this.props.confirmedBy;
  }
  get checkedInBy(): string | null {
    return this.props.checkedInBy;
  }
  get completedBy(): string | null {
    return this.props.completedBy;
  }
  get cancelledBy(): string | null {
    return this.props.cancelledBy;
  }
  get cancellationReason(): string | null {
    return this.props.cancellationReason;
  }
  get createdAt(): Date {
    return copy(this.props.createdAt);
  }
  get updatedAt(): Date {
    return copy(this.props.updatedAt);
  }
  get confirmedAt(): Date | null {
    return copyOrNull(this.props.confirmedAt);
  }
  get checkedInAt(): Date | null {
    return copyOrNull(this.props.checkedInAt);
  }
  get completedAt(): Date | null {
    return copyOrNull(this.props.completedAt);
  }
  get cancelledAt(): Date | null {
    return copyOrNull(this.props.cancelledAt);
  }
}
