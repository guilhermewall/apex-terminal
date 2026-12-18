import { ErrorCode } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

export class PartySizeExceedsCapacityError extends DomainError {
  readonly code = ErrorCode.PARTY_SIZE_EXCEEDS_CAPACITY;

  constructor(resourceName: string, capacity: number) {
    const message = `${resourceName} recebe até ${capacity} pessoas.`;
    super(message, [{ field: 'partySize', message }]);
  }
}
