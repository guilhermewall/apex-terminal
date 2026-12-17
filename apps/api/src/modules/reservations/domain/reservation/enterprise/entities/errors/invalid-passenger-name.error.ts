import { ValidationDomainError } from '@/core/errors/validation-domain-error';

export class InvalidPassengerNameError extends ValidationDomainError {
  constructor() {
    super('Nome do passageiro inválido.', [
      { field: 'passenger.fullName', message: 'Informe o nome completo do passageiro.' },
    ]);
  }
}
