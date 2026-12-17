import { isValidCpf } from '@apex/contracts';
import { type Either, left, right } from '@/core/either';
import { InvalidDocumentError } from './errors/invalid-document.error';

export type DocumentKind = 'CPF' | 'PASSPORT';

const PASSPORT = /^[A-Z0-9]{6,9}$/;
const CPF_SHAPE = /^[\d.-]+$/;

/**
 * CPF ou passaporte, normalizado: CPF guardado só com os 11 dígitos, passaporte em maiúsculas.
 * Mesma regra de `passengerInput` em @apex/contracts (CPF validado pelos dígitos verificadores).
 */
export class Document {
  private constructor(
    private readonly _value: string,
    readonly kind: DocumentKind,
  ) {}

  get value(): string {
    return this._value;
  }

  static create(raw: string): Either<InvalidDocumentError, Document> {
    const trimmed = raw.trim();

    if (CPF_SHAPE.test(trimmed)) {
      const digits = trimmed.replace(/\D/g, '');
      if (digits.length === 11 && isValidCpf(digits)) return right(new Document(digits, 'CPF'));
      return left(new InvalidDocumentError());
    }

    const passport = trimmed.toUpperCase();
    if (PASSPORT.test(passport)) return right(new Document(passport, 'PASSPORT'));
    return left(new InvalidDocumentError());
  }

  /** CPF: `***.982.247-**`; passaporte: só os 3 últimos caracteres visíveis. */
  masked(): string {
    if (this.kind === 'CPF') {
      return `***.${this._value.slice(3, 6)}.${this._value.slice(6, 9)}-**`;
    }
    return `${'*'.repeat(this._value.length - 3)}${this._value.slice(-3)}`;
  }
}
