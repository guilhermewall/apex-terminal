import { type Either, left, right } from '@/core/either';
import type { ForbiddenActionError } from '@/core/errors/forbidden-action.error';
import type { ValidationDomainError } from '@/core/errors/validation-domain-error';
import type { DomainEvents } from '@/core/events/domain-events';
import type { DateProvider } from '@/core/ports/date-provider';
import type { TransactionManager } from '@/core/ports/transaction-manager';
import type { Actor } from '@/core/types/actor';
import type { ResourcesRepository } from '@/modules/slots/domain/slot/application/repositories/resources.repository';
import type { SlotsRepository } from '@/modules/slots/domain/slot/application/repositories/slots.repository';
import { ResourceNotFoundError } from '@/modules/slots/domain/slot/application/use-cases/errors/resource-not-found.error';
import { SlotNotFoundError } from '@/modules/slots/domain/slot/application/use-cases/errors/slot-not-found.error';
import { SlotAlreadyStartedError } from '../../enterprise/entities/errors/slot-already-started.error';
import { Passenger } from '../../enterprise/entities/passenger';
import { Reservation } from '../../enterprise/entities/reservation';
import { Document } from '../../enterprise/entities/value-objects/document';
import { Email } from '../../enterprise/entities/value-objects/email';
import { PartySize } from '../../enterprise/entities/value-objects/party-size';
import { ReservationCode } from '../../enterprise/entities/value-objects/reservation-code';
import type { ReservationsRepository } from '../repositories/reservations.repository';
import type { CodeGenerator } from '../services/code-generator';
import { assertStaff } from './assert-staff';
import { PartySizeExceedsCapacityError } from './errors/party-size-exceeds-capacity.error';
import { PartySizeRequiredError } from './errors/party-size-required.error';
import { SlotNotAvailableError } from './errors/slot-not-available.error';

const MAX_CODE_ATTEMPTS = 3;

export interface CreateReservationInput {
  actor: Actor;
  slotId: string;
  partySize?: number;
  passenger: {
    fullName: string;
    document: string;
    email: string;
    aircraftRegistration?: string;
  };
  notes?: string;
}

type CreateFailure =
  | ForbiddenActionError
  | ValidationDomainError
  | SlotNotFoundError
  | ResourceNotFoundError
  | SlotNotAvailableError
  | SlotAlreadyStartedError
  | PartySizeRequiredError
  | PartySizeExceedsCapacityError;

export type CreateReservationOutput = Either<CreateFailure, { reservation: Reservation }>;

export class CreateReservationUseCase {
  constructor(
    private readonly reservations: ReservationsRepository,
    private readonly slots: SlotsRepository,
    private readonly resources: ResourcesRepository,
    private readonly codes: CodeGenerator,
    private readonly transactions: TransactionManager,
    private readonly domainEvents: DomainEvents,
    private readonly dates: DateProvider,
  ) {}

  async execute(input: CreateReservationInput): Promise<CreateReservationOutput> {
    const staff = assertStaff(input.actor);
    if (staff.isLeft()) return left(staff.value);

    const document = Document.create(input.passenger.document);
    if (document.isLeft()) return left(document.value);
    const email = Email.create(input.passenger.email);
    if (email.isLeft()) return left(email.value);
    const passenger = Passenger.create({
      fullName: input.passenger.fullName,
      document: document.value,
      email: email.value,
      aircraftRegistration: input.passenger.aircraftRegistration ?? null,
    });
    if (passenger.isLeft()) return left(passenger.value);

    let requested: PartySize | null = null;
    if (input.partySize !== undefined) {
      const partySize = PartySize.create(input.partySize);
      if (partySize.isLeft()) return left(partySize.value);
      requested = partySize.value;
    }

    const outcome = await this.transactions.run<CreateReservationOutput>(async () => {
      const slot = await this.slots.findByIdForUpdate(input.slotId);
      if (!slot) return left(new SlotNotFoundError());
      if (slot.isRemoved || (await this.reservations.hasOccupying(input.slotId))) {
        return left(new SlotNotAvailableError());
      }
      const now = this.dates.now();
      if (slot.hasStarted(now)) return left(new SlotAlreadyStartedError());

      const resource = await this.resources.findById(slot.resourceId.toString());
      if (!resource) return left(new ResourceNotFoundError());

      let partySize: PartySize | null = null;
      if (resource.capacity !== null) {
        if (requested === null) return left(new PartySizeRequiredError());
        if (requested.value > resource.capacity) {
          return left(new PartySizeExceedsCapacityError(resource.name, resource.capacity));
        }
        partySize = requested;
      }

      const code = await this.allocateCode();
      const reservation = Reservation.create(
        {
          code,
          slotId: input.slotId,
          passenger: passenger.value,
          partySize,
          notes: input.notes?.trim() || null,
          createdBy: input.actor.userId,
        },
        now,
      );
      await this.reservations.create(reservation);
      return right({ reservation });
    });

    if (outcome.isRight())
      await this.domainEvents.dispatch(outcome.value.reservation, 'post-commit');
    return outcome;
  }

  /**
   * Gerado só depois de todas as validações. Até 3 tentativas pulando códigos já usados; esgotar
   * ou receber um código fora do formato são defeitos do servidor, não erros do cliente.
   */
  private async allocateCode(): Promise<ReservationCode> {
    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
      const code = ReservationCode.create(this.codes.generate());
      if (code.isLeft()) throw code.value;
      if (!(await this.reservations.existsByCode(code.value.value))) return code.value;
    }
    throw new Error(
      `Não foi possível gerar um código de reserva único em ${MAX_CODE_ATTEMPTS} tentativas.`,
    );
  }
}
