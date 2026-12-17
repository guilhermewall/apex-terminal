import { ValidationDomainError } from '@/core/errors/validation-domain-error';

export class InvalidDocumentError extends ValidationDomainError {
  constructor() {
    super('Documento inválido.', [
      {
        field: 'document',
        message: 'Informe um CPF válido (11 dígitos) ou um passaporte (6 a 9 letras ou números).',
      },
    ]);
  }
}
