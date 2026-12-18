import {
  type CancelReservationBody,
  cancelReservationBody,
  ErrorCode,
  reservationResponse,
  uuid,
} from '@apex/contracts';
import { Body, Controller, Delete, HttpCode, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  ApiDomainErrors,
  ApiZodBody,
  ApiZodResponse,
  AUTH_ERRORS,
} from '@/infra/http/api-zod.decorators';
import type { AuthenticatedUser } from '@/infra/http/auth/authenticated-user';
import { CurrentUser } from '@/infra/http/auth/current-user.decorator';
import { Roles } from '@/infra/http/auth/roles.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { CancelReservationUseCase } from '@/modules/reservations/domain/reservation/application/use-cases/cancel-reservation.use-case';
import { ReservationResponder } from '../reservation-responder';

@ApiTags('reservations')
@ApiBearerAuth()
@Controller('reservations')
export class CancelReservationController {
  constructor(
    private readonly cancelReservation: CancelReservationUseCase,
    private readonly responder: ReservationResponder,
  ) {}

  @Roles('AGENT', 'ADMIN')
  @Delete(':id')
  @HttpCode(200)
  @ApiZodBody(cancelReservationBody)
  @ApiZodResponse(200, reservationResponse)
  @ApiDomainErrors(
    ...AUTH_ERRORS,
    ErrorCode.FORBIDDEN_ACTION,
    ErrorCode.VALIDATION_ERROR,
    ErrorCode.RESERVATION_NOT_FOUND,
    ErrorCode.SLOT_NOT_FOUND,
    ErrorCode.RESERVATION_IMMUTABLE,
    ErrorCode.INVALID_STATUS_TRANSITION,
    ErrorCode.CANCELLATION_WINDOW_CLOSED,
    ErrorCode.CONCURRENT_OPERATION,
  )
  async handle(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(uuid)) id: string,
    // O corpo é opcional: sem ele o Express 5 deixa `req.body` indefinido, e o default vira `{}`.
    @Body(new ZodValidationPipe(cancelReservationBody.default({}))) body: CancelReservationBody,
  ) {
    unwrap(
      await this.cancelReservation.execute({
        actor,
        reservationId: id,
        reason: body.reason ?? null,
      }),
    );
    return this.responder.respond(actor, id);
  }
}
