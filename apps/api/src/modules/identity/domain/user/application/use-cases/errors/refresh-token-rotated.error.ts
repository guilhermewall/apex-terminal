import { ErrorCode } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

/** Token já trocado há instantes (ex.: outra aba renovou primeiro): o cliente deve reler a sessão. */
export class RefreshTokenRotatedError extends DomainError {
  readonly code = ErrorCode.REFRESH_TOKEN_ROTATED;

  constructor() {
    super('Sessão atualizada em outra aba. Tente novamente.');
  }
}
