import { ValidationDomainError } from '../../../../../../../../core/errors/validation-domain-error';

export class InvalidTimeWindowError extends ValidationDomainError {
  constructor() {
    super('Janela de horário inválida.', [
      { field: 'endsAt', message: 'O fim precisa ser depois do início.' },
    ]);
  }
}
