import { type Either, left, right } from '@/core/either';
import { ForbiddenActionError } from '@/core/errors/forbidden-action.error';
import type { Actor } from '@/core/types/actor';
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
    return right({ board: await this.boardReader.board(input.date) });
  }
}
