import { ErrorCode, reservationResponse, uuid } from '@apex/contracts';
import { Controller, HttpCode, Param, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiDomainErrors, ApiZodResponse, AUTH_ERRORS } from '@/infra/http/api-zod.decorators';
import type { AuthenticatedUser } from '@/infra/http/auth/authenticated-user';
import { CurrentUser } from '@/infra/http/auth/current-user.decorator';
import { Roles } from '@/infra/http/auth/roles.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { CheckInReservationUseCase } from '@/modules/reservations/domain/reservation/application/use-cases/check-in-reservation.use-case';
import { ReservationResponder } from '../reservation-responder';

@ApiTags('reservations')
@ApiBearerAuth()
@Controller('reservations')
export class CheckInReservationController {
  constructor(
    private readonly checkinReservation: CheckInReservationUseCase,
    private readonly responder: ReservationResponder,
  ) {}

  @Roles('AGENT', 'ADMIN')
  @Patch(':id/checkin')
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
    ErrorCode.CHECK_IN_WINDOW,
    ErrorCode.CONCURRENT_OPERATION,
  )
  async handle(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(uuid)) id: string,
  ) {
    unwrap(await this.checkinReservation.execute({ actor, reservationId: id }));
    return this.responder.respond(actor, id);
  }
}
