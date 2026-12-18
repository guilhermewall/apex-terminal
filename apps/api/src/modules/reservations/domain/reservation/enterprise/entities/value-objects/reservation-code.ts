import { type Either, left, right } from '@/core/either';
import { InvalidReservationCodeError } from './errors/invalid-reservation-code.error';

/** `APX-` + 4 caracteres sem ambiguidade visual (sem I, O, 0, 1). */
const FORMAT = /^APX-[A-HJ-NP-Z2-9]{4}$/;

export class ReservationCode {
  private constructor(private readonly _value: string) {}

  get value(): string {
    return this._value;
  }

  static create(raw: string): Either<InvalidReservationCodeError, ReservationCode> {
    if (!FORMAT.test(raw)) return left(new InvalidReservationCodeError());
    return right(new ReservationCode(raw));
  }

  /** Reidratação a partir da persistência: não revalida o formato. */
  static restore(value: string): ReservationCode {
    return new ReservationCode(value);
  }
}
