import type { Role } from '@apex/contracts';
import { Entity } from '@/core/entities/entity';
import type { UniqueEntityId } from '@/core/entities/unique-entity-id';

export interface UserProps {
  name: string;
  email: string;
  /** Nulo para usuários que entram só pelo Google (plano futuro). */
  passwordHash: string | null;
  role: Role;
  googleId: string | null;
  createdAt: Date;
}

/** E-mail é identidade: guardado e buscado sempre em minúsculas e sem espaços nas pontas. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export class User extends Entity<UserProps> {
  static create(
    input: {
      name: string;
      email: string;
      passwordHash: string | null;
      role: Role;
      googleId?: string | null;
    },
    now: Date,
  ): User {
    return new User({
      name: input.name,
      email: normalizeEmail(input.email),
      passwordHash: input.passwordHash,
      role: input.role,
      googleId: input.googleId ?? null,
      createdAt: now,
    });
  }

  /** Reidratação a partir da persistência. */
  static restore(props: UserProps, id?: UniqueEntityId): User {
    return new User(props, id);
  }

  get name(): string {
    return this.props.name;
  }
  get email(): string {
    return this.props.email;
  }
  get passwordHash(): string | null {
    return this.props.passwordHash;
  }
  get role(): Role {
    return this.props.role;
  }
  get googleId(): string | null {
    return this.props.googleId;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
}
