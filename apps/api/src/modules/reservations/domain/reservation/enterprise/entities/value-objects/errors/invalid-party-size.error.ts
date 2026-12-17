import { ValidationDomainError } from '@/core/errors/validation-domain-error';

export class InvalidPartySizeError extends ValidationDomainError {
  constructor() {
    super('Número de pessoas inválido.', [
      { field: 'partySize', message: 'Informe um número inteiro de 1 a 50 pessoas.' },
    ]);
  }
}
