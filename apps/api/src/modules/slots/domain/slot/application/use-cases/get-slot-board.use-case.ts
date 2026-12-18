import { type Either, left, right } from '@/core/either';
import { ForbiddenActionError } from '@/core/errors/forbidden-action.error';
import type { Actor } from '@/core/types/actor';
import { resolveSlotBoardStatus } from '../../enterprise/services/resolve-slot-board-status';
import type { SlotBoardReader, SlotBoardRow } from '../repositories/slot-board.reader';

export interface GetSlotBoardInput {
  actor: Actor;
  date: string;
}

export type GetSlotBoardOutput = Either<ForbiddenActionError, { board: SlotBoardRow[] }>;

export class GetSlotBoardUseCase {
  constructor(private readonly boardReader: SlotBoardReader) {}

  async execute(input: GetSlotBoardInput): Promise<GetSlotBoardOutput> {
    if (input.actor.role !== 'ADMIN') return left(new ForbiddenActionError());

    const raw = await this.boardReader.board(input.date);
    const board = raw.map(({ resource, slots }) => ({
      resource,
      slots: slots.map(({ slot, reservations, createdByName }) => ({
        slot,
        createdByName,
        ...resolveSlotBoardStatus(reservations),
      })),
    }));
    return right({ board });
  }
}
