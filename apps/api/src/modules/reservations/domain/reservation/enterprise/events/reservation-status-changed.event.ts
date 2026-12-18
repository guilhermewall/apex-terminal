import type { ReservationStatus } from '@apex/contracts';
import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import type { DomainEvent } from '@/core/events/domain-event';

export interface ReservationStatusChangedInput {
  reservationId: string;
  code: string;
  slotId: string;
  fromStatus: ReservationStatus | null;
  toStatus: ReservationStatus;
  /** `null` quando o sistema age sozinho (ex.: cancelamento por conflito). */
  actorId: string | null;
  reason: string | null;
  cause?: 'SLOT_CONFLICT';
  occurredAt: Date;
}

/**
 * Base de todos os eventos de ciclo de vida. Guarda um retrato imutável dos fatos
 * (ids, status, ator), sem referência ao agregado, para o handler não depender do estado atual.
 */
export abstract class ReservationStatusChangedEvent implements DomainEvent {
  abstract readonly name: string;

  readonly reservationId: string;
  readonly code: string;
  readonly slotId: string;
  readonly fromStatus: ReservationStatus | null;
  readonly toStatus: ReservationStatus;
  readonly actorId: string | null;
  readonly actorKind: 'USER' | 'SYSTEM';
  readonly reason: string | null;
  readonly cause?: 'SLOT_CONFLICT';
  readonly occurredAt: Date;

  constructor(input: ReservationStatusChangedInput) {
    this.reservationId = input.reservationId;
    this.code = input.code;
    this.slotId = input.slotId;
    this.fromStatus = input.fromStatus;
    this.toStatus = input.toStatus;
    this.actorId = input.actorId;
    this.actorKind = input.actorId === null ? 'SYSTEM' : 'USER';
    this.reason = input.reason;
    if (input.cause) this.cause = input.cause;
    this.occurredAt = new Date(input.occurredAt);
  }

  aggregateId(): UniqueEntityId {
    return new UniqueEntityId(this.reservationId);
  }
}
