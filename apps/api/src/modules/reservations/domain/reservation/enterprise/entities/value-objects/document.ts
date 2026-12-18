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

  /**
   * Reidratação a partir da persistência: não valida de novo (uma linha histórica nunca deve
   * ser recusada na leitura). A coluna guarda o valor já normalizado, então o tipo se deduz:
   * 11 dígitos é CPF (o único formato que `create` normaliza assim), o resto é passaporte.
   */
  static restore(value: string): Document {
    return new Document(value, /^\d{11}$/.test(value) ? 'CPF' : 'PASSPORT');
  }

  /** Documento completo para quem pode vê-lo: CPF `529.982.247-25`; passaporte como está. */
  formatted(): string {
    if (this.kind === 'CPF') {
      const v = this._value;
      return `${v.slice(0, 3)}.${v.slice(3, 6)}.${v.slice(6, 9)}-${v.slice(9)}`;
    }
    return this._value;
  }

  /** CPF: `***.982.247-**`; passaporte: só os 3 últimos caracteres visíveis. */
  masked(): string {
    if (this.kind === 'CPF') {
      return `***.${this._value.slice(3, 6)}.${this._value.slice(6, 9)}-**`;
    }
    return `${'*'.repeat(this._value.length - 3)}${this._value.slice(-3)}`;
  }
}
