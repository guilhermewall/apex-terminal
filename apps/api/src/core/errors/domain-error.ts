import type { ErrorCode } from '@apex/contracts';

export interface DomainErrorField {
  field: string;
  message: string;
}

/** Base dos erros esperados do domínio. Nunca é lançada: use casos de uso retornando Left. */
export abstract class DomainError extends Error {
  abstract readonly code: ErrorCode;
  readonly fields?: DomainErrorField[];

  constructor(message: string, fields?: DomainErrorField[]) {
    super(message);
    this.name = new.target.name;
    this.fields = fields;
  }
}
