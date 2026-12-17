import type { User } from '../../enterprise/entities/user';

export abstract class UsersRepository {
  /** Recebe o e-mail já normalizado (minúsculas, sem espaços). */
  abstract findByEmail(email: string): Promise<User | null>;
  abstract findById(id: string): Promise<User | null>;
}
