import type { Role } from '@apex/contracts';
import { type Either, left, right } from '@/core/either';
import type { UsersRepository } from '../repositories/users.repository';
import { UserNotFoundError } from './errors/user-not-found.error';

export interface GetCurrentUserInput {
  userId: string;
}

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export type GetCurrentUserOutput = Either<UserNotFoundError, CurrentUser>;

export class GetCurrentUserUseCase {
  constructor(private readonly users: UsersRepository) {}

  async execute(input: GetCurrentUserInput): Promise<GetCurrentUserOutput> {
    const user = await this.users.findById(input.userId);
    // Token válido de um usuário que não existe mais: a sessão deixa de valer.
    if (!user) return left(new UserNotFoundError());
    return right({ id: user.id.toString(), name: user.name, email: user.email, role: user.role });
  }
}
