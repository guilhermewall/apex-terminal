import { ValidationDomainError } from '@/core/errors/validation-domain-error';

export class InvalidEmailError extends ValidationDomainError {
  constructor() {
    super('E-mail inválido.', [{ field: 'email', message: 'Informe um e-mail válido.' }]);
  }
}
