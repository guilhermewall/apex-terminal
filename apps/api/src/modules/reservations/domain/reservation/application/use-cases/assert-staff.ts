import { type Either, left, right } from '@/core/either';
import { ForbiddenActionError } from '@/core/errors/forbidden-action.error';
import type { Actor } from '@/core/types/actor';

/** Reservas são operadas pela equipe: AGENT ou ADMIN. Deve ser a primeira checagem de todo use case. */
export function assertStaff(actor: Actor): Either<ForbiddenActionError, void> {
  if (actor.role !== 'AGENT' && actor.role !== 'ADMIN') return left(new ForbiddenActionError());
  return right(undefined);
}
