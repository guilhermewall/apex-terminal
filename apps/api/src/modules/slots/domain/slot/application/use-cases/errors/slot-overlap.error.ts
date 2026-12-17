import { ErrorCode } from '@apex/contracts';
import { DomainError } from '../../../../../../../core/errors/domain-error';

export class SlotOverlapError extends DomainError {
  readonly code = ErrorCode.SLOT_OVERLAP;
}
