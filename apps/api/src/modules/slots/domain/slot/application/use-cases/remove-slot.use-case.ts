import { type Either, left, right } from '../../../../../../core/either';
import type { DomainEvents } from '../../../../../../core/events/domain-events';
import { ForbiddenActionError } from '../../../../../../core/errors/forbidden-action.error';
import type { DateProvider } from '../../../../../../core/ports/date-provider';
import type { TransactionManager } from '../../../../../../core/ports/transaction-manager';
import type { Actor } from '../../../../../../core/types/actor';
import type { Slot } from '../../enterprise/entities/slot';
import type { SlotReservationsCounter } from '../repositories/slot-reservations-counter';
import type { SlotsRepository } from '../repositories/slots.repository';
import { SlotHasReservationsError } from './errors/slot-has-reservations.error';
import { SlotNotFoundError } from './errors/slot-not-found.error';

export interface RemoveSlotInput {
  actor: Actor;
  slotId: string;
}

export type RemoveSlotOutput = Either<
  ForbiddenActionError | SlotNotFoundError | SlotHasReservationsError,
  void
>;

export class RemoveSlotUseCase {
  constructor(
    private readonly slots: SlotsRepository,
    private readonly reservations: SlotReservationsCounter,
    private readonly transactions: TransactionManager,
    private readonly domainEvents: DomainEvents,
    private readonly dates: DateProvider,
  ) {}

  async execute(input: RemoveSlotInput): Promise<RemoveSlotOutput> {
    if (input.actor.role !== 'ADMIN') return left(new ForbiddenActionError());

    let removed: Slot | null = null;
    const outcome = await this.transactions.run<RemoveSlotOutput>(async () => {
      const slot = await this.slots.findById(input.slotId);
      if (!slot || slot.isRemoved) return left(new SlotNotFoundError());

      if ((await this.reservations.countNonCancelled(input.slotId)) > 0) {
        return left(new SlotHasReservationsError());
      }

      slot.remove(this.dates.now());
      await this.slots.save(slot);
      removed = slot;
      return right(undefined);
    });

    if (outcome.isRight() && removed) await this.domainEvents.dispatch(removed, 'post-commit');
    return outcome;
  }
}
