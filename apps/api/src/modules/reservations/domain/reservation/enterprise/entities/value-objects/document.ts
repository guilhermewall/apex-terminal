import { parseDocument } from '@apex/contracts';
import { type Either, left, right } from '@/core/either';
import { InvalidDocumentError } from './errors/invalid-document.error';

export type DocumentKind = 'CPF' | 'PASSPORT';

/**
 * CPF ou passaporte, normalizado: CPF guardado só com os 11 dígitos, passaporte em maiúsculas.
 * Classificação e normalização vêm de `parseDocument` em @apex/contracts, a mesma usada por `passengerInput`.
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
    const parsed = parseDocument(raw);
    if (!parsed) return left(new InvalidDocumentError());
    return right(new Document(parsed.value, parsed.kind));
  }

  /** CPF: `***.982.247-**`; passaporte: só os 3 últimos caracteres visíveis. */
  masked(): string {
    if (this.kind === 'CPF') {
      return `***.${this._value.slice(3, 6)}.${this._value.slice(6, 9)}-**`;
    }
    return `${'*'.repeat(this._value.length - 3)}${this._value.slice(-3)}`;
  }
}
