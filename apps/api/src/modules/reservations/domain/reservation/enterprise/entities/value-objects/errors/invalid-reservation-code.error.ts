import { ValidationDomainError } from '@/core/errors/validation-domain-error';

export class InvalidReservationCodeError extends ValidationDomainError {
  constructor() {
    super('Código de reserva inválido.', [
      { field: 'code', message: 'O código precisa seguir o formato APX-XXXX.' },
    ]);
  }
}
