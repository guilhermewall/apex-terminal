import { type Either, left, right } from '@/core/either';
import { InvalidPartySizeError } from './errors/invalid-party-size.error';

export class PartySize {
  static readonly MIN = 1;
  static readonly MAX = 50;

  private constructor(private readonly _value: number) {}

  get value(): number {
    return this._value;
  }

  static create(n: number): Either<InvalidPartySizeError, PartySize> {
    if (!Number.isInteger(n) || n < PartySize.MIN || n > PartySize.MAX) {
      return left(new InvalidPartySizeError());
    }
    return right(new PartySize(n));
  }

  /** Reidratação a partir da persistência: não valida de novo (limites podem mudar com o tempo). */
  static restore(n: number): PartySize {
    return new PartySize(n);
  }
}
