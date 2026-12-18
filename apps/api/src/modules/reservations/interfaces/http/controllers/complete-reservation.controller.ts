import { ErrorCode, reservationResponse, uuid } from '@apex/contracts';
import { Controller, HttpCode, Param, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiDomainErrors, ApiZodResponse, AUTH_ERRORS } from '@/infra/http/api-zod.decorators';
import type { AuthenticatedUser } from '@/infra/http/auth/authenticated-user';
import { CurrentUser } from '@/infra/http/auth/current-user.decorator';
import { Roles } from '@/infra/http/auth/roles.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { CompleteReservationUseCase } from '@/modules/reservations/domain/reservation/application/use-cases/complete-reservation.use-case';
import { ReservationResponder } from '../reservation-responder';

@ApiTags('reservations')
@ApiBearerAuth()
@Controller('reservations')
export class CompleteReservationController {
  constructor(
    private readonly completeReservation: CompleteReservationUseCase,
    private readonly responder: ReservationResponder,
  ) {}

  @Roles('AGENT', 'ADMIN')
  @Patch(':id/complete')
  @HttpCode(200)
  @ApiZodResponse(200, reservationResponse)
  @ApiDomainErrors(
    ...AUTH_ERRORS,
    ErrorCode.FORBIDDEN_ACTION,
    ErrorCode.VALIDATION_ERROR,
    ErrorCode.RESERVATION_NOT_FOUND,
    ErrorCode.SLOT_NOT_FOUND,
    ErrorCode.RESERVATION_IMMUTABLE,
    ErrorCode.INVALID_STATUS_TRANSITION,
    ErrorCode.RESERVATION_NOT_STARTED,
    ErrorCode.CONCURRENT_OPERATION,
  )
  async handle(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(uuid)) id: string,
  ) {
    unwrap(await this.completeReservation.execute({ actor, reservationId: id }));
    return this.responder.respond(actor, id);
  }
}
