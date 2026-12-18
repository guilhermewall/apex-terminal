import { emailSchema } from '@apex/contracts';
import { type Either, left, right } from '@/core/either';
import { InvalidEmailError } from './errors/invalid-email.error';

/** E-mail normalizado (trim + minúsculas), validado pelo mesmo schema dos contratos. */
export class Email {
  private constructor(private readonly _value: string) {}

  get value(): string {
    return this._value;
  }

  static create(raw: string): Either<InvalidEmailError, Email> {
    const normalized = raw.trim().toLowerCase();
    if (!emailSchema.safeParse(normalized).success) return left(new InvalidEmailError());
    return right(new Email(normalized));
  }

  /** Reidratação a partir da persistência: não valida nem normaliza de novo. */
  static restore(value: string): Email {
    return new Email(value);
  }
}
