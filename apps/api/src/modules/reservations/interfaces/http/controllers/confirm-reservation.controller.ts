import { confirmReservationResponse, uuid } from '@apex/contracts';
import { Controller, HttpCode, Param, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiZodResponse } from '@/infra/http/api-zod.decorators';
import type { AuthenticatedUser } from '@/infra/http/auth/authenticated-user';
import { CurrentUser } from '@/infra/http/auth/current-user.decorator';
import { Roles } from '@/infra/http/auth/roles.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { ConfirmReservationUseCase } from '@/modules/reservations/domain/reservation/application/use-cases/confirm-reservation.use-case';
import { ReservationResponder } from '../reservation-responder';

@ApiTags('reservations')
@ApiBearerAuth()
@Controller('reservations')
export class ConfirmReservationController {
  constructor(
    private readonly confirmReservation: ConfirmReservationUseCase,
    private readonly responder: ReservationResponder,
  ) {}

  @Roles('AGENT', 'ADMIN')
  @Patch(':id/confirm')
  @HttpCode(200)
  @ApiZodResponse(200, confirmReservationResponse)
  async handle(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(uuid)) id: string,
  ) {
    const { rejectedCount } = unwrap(
      await this.confirmReservation.execute({ actor, reservationId: id }),
    );
    return { ...(await this.responder.respond(actor, id)), rejectedCount };
  }
}
