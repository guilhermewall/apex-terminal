import type { Prisma, Reservation as PrismaReservation } from '@prisma/client';
import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import { Passenger } from '@/modules/reservations/domain/reservation/enterprise/entities/passenger';
import { Reservation } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation';
import { Document } from '@/modules/reservations/domain/reservation/enterprise/entities/value-objects/document';
import { Email } from '@/modules/reservations/domain/reservation/enterprise/entities/value-objects/email';
import { PartySize } from '@/modules/reservations/domain/reservation/enterprise/entities/value-objects/party-size';
import { ReservationCode } from '@/modules/reservations/domain/reservation/enterprise/entities/value-objects/reservation-code';

const copyOrNull = (d: Date | null): Date | null => (d ? new Date(d) : null);

/**
 * O passageiro é parte do agregado e vive em colunas embutidas: aqui ele é montado e desmontado.
 * `toDomain` só reidrata (`restore`): dados já persistidos não passam por validação de novo,
 * senão uma linha histórica que as regras de hoje recusariam deixaria de ser legível.
 */
export class PrismaReservationMapper {
  static toDomain(raw: PrismaReservation): Reservation {
    return Reservation.restore(
      {
        code: ReservationCode.restore(raw.code),
        slotId: raw.slotId,
        passenger: Passenger.restore({
          fullName: raw.passengerName,
          document: Document.restore(raw.passengerDocument),
          email: Email.restore(raw.passengerEmail),
          aircraftRegistration: raw.aircraftRegistration,
        }),
        partySize: raw.partySize === null ? null : PartySize.restore(raw.partySize),
        status: raw.status,
        notes: raw.notes,
        createdBy: raw.createdById,
        confirmedBy: raw.confirmedById,
        checkedInBy: raw.checkedInById,
        completedBy: raw.completedById,
        cancelledBy: raw.cancelledById,
        cancellationReason: raw.cancellationReason,
        cancellationCause: raw.cancellationCause,
        createdAt: new Date(raw.createdAt),
        updatedAt: new Date(raw.updatedAt),
        confirmedAt: copyOrNull(raw.confirmedAt),
        checkedInAt: copyOrNull(raw.checkedInAt),
        completedAt: copyOrNull(raw.completedAt),
        cancelledAt: copyOrNull(raw.cancelledAt),
      },
      new UniqueEntityId(raw.id),
    );
  }

  static toPrisma(reservation: Reservation): Prisma.ReservationUncheckedCreateInput {
    const { passenger } = reservation;
    return {
      id: reservation.id.toString(),
      code: reservation.code.value,
      slotId: reservation.slotId,
      status: reservation.status,
      partySize: reservation.partySize?.value ?? null,
      notes: reservation.notes,
      passengerName: passenger.fullName,
      passengerDocument: passenger.document.value,
      passengerEmail: passenger.email.value,
      aircraftRegistration: passenger.aircraftRegistration,
      createdById: reservation.createdBy,
      confirmedById: reservation.confirmedBy,
      checkedInById: reservation.checkedInBy,
      completedById: reservation.completedBy,
      cancelledById: reservation.cancelledBy,
      cancellationReason: reservation.cancellationReason,
      cancellationCause: reservation.cancellationCause,
      confirmedAt: reservation.confirmedAt,
      checkedInAt: reservation.checkedInAt,
      completedAt: reservation.completedAt,
      cancelledAt: reservation.cancelledAt,
      createdAt: reservation.createdAt,
      updatedAt: reservation.updatedAt,
    };
  }

  /**
   * Só o que o ciclo de vida muda (status, quem/quando de cada transição, motivo, updatedAt).
   * Código, slot, criador, passageiro e createdAt nunca são reescritos por um save: uma leitura
   * velha não pode desfazer o que outra transação gravou nessas colunas.
   */
  static toPrismaLifecycleUpdate(reservation: Reservation): Prisma.ReservationUncheckedUpdateInput {
    return {
      status: reservation.status,
      confirmedById: reservation.confirmedBy,
      checkedInById: reservation.checkedInBy,
      completedById: reservation.completedBy,
      cancelledById: reservation.cancelledBy,
      cancellationReason: reservation.cancellationReason,
      cancellationCause: reservation.cancellationCause,
      confirmedAt: reservation.confirmedAt,
      checkedInAt: reservation.checkedInAt,
      completedAt: reservation.completedAt,
      cancelledAt: reservation.cancelledAt,
      updatedAt: reservation.updatedAt,
    };
  }
}
