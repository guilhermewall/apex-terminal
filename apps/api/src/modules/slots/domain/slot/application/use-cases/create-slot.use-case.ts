import { type Either, left, right } from '@/core/either';
import type { DomainEvents } from '@/core/events/domain-events';
import { ForbiddenActionError } from '@/core/errors/forbidden-action.error';
import type { DateProvider } from '@/core/ports/date-provider';
import type { TransactionManager } from '@/core/ports/transaction-manager';
import type { Actor } from '@/core/types/actor';
import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import { TimeWindow } from '@/modules/slots/domain/slot/enterprise/entities/value-objects/time-window';
import type { ResourcesRepository } from '../repositories/resources.repository';
import type { SlotsRepository } from '../repositories/slots.repository';
import { InvalidTimeWindowError } from '@/modules/slots/domain/slot/enterprise/entities/value-objects/errors/invalid-time-window.error';
import { ResourceNotFoundError } from './errors/resource-not-found.error';
import { SlotInPastError } from './errors/slot-in-past.error';
import { SlotOverlapError } from './errors/slot-overlap.error';
import { formatSaoPauloTime } from './format-sao-paulo-time';

export interface CreateSlotInput {
  actor: Actor;
  resourceId: string;
  startsAt: Date;
  endsAt: Date;
}

export type CreateSlotOutput = Either<
  | ForbiddenActionError
  | ResourceNotFoundError
  | InvalidTimeWindowError
  | SlotInPastError
  | SlotOverlapError,
  { slot: Slot }
>;

export class CreateSlotUseCase {
  constructor(
    private readonly resources: ResourcesRepository,
    private readonly slots: SlotsRepository,
    private readonly transactions: TransactionManager,
    private readonly domainEvents: DomainEvents,
    private readonly dates: DateProvider,
  ) {}

  async execute(input: CreateSlotInput): Promise<CreateSlotOutput> {
    if (input.actor.role !== 'ADMIN') return left(new ForbiddenActionError());

    const resource = await this.resources.findById(input.resourceId);
    if (!resource) return left(new ResourceNotFoundError());

    const window = TimeWindow.create(input.startsAt, input.endsAt);
    if (window.isLeft()) return left(window.value);
    // Um slot que já começou (ou começa agora) nunca poderia ser reservado (a reserva cairia em
    // SLOT_ALREADY_STARTED), então criá-lo não faz sentido: SLOT_IN_PAST.
    if (input.startsAt.getTime() <= this.dates.now().getTime()) return left(new SlotInPastError());

    // O try/catch fica FORA do `run`: a violação de R10 aborta a transação do Postgres, que precisa
    // desfazer (erro lançado) antes de virarmos o left (contrato do TransactionManager).
    let outcome: CreateSlotOutput;
    try {
      outcome = await this.transactions.run<CreateSlotOutput>(async () => {
        await this.slots.lockResource(input.resourceId);
        const clash = await this.slots.findOverlapping(input.resourceId, window.value);
        if (clash) {
          const from = formatSaoPauloTime(clash.window.startsAt);
          const to = formatSaoPauloTime(clash.window.endsAt);
          return left(
            new SlotOverlapError(
              `O ${resource.name} já tem um slot das ${from} às ${to} que sobrepõe este horário.`,
            ),
          );
        }

        const slot = Slot.create(
          {
            resourceId: new UniqueEntityId(input.resourceId),
            window: window.value,
            createdBy: input.actor.userId,
          },
          this.dates.now(),
        );
        await this.slots.create(slot);
        return right({ slot });
      });
    } catch (error) {
      // R10 no banco venceu a corrida contra a checagem acima.
      if (error instanceof SlotOverlapError) return left(error);
      throw error;
    }

    if (outcome.isRight()) await this.domainEvents.dispatch(outcome.value.slot, 'post-commit');
    return outcome;
  }
}
