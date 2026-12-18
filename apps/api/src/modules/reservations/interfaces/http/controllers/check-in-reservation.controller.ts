import { reservationResponse, uuid } from '@apex/contracts';
import { Controller, HttpCode, Param, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiZodResponse } from '@/infra/http/api-zod.decorators';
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
  async handle(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(uuid)) id: string,
  ) {
    unwrap(await this.checkinReservation.execute({ actor, reservationId: id }));
    return this.responder.respond(actor, id);
  }
}
