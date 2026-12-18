import { reservationResponse, uuid } from '@apex/contracts';
import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiZodResponse } from '@/infra/http/api-zod.decorators';
import type { AuthenticatedUser } from '@/infra/http/auth/authenticated-user';
import { CurrentUser } from '@/infra/http/auth/current-user.decorator';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { ReservationResponder } from '../reservation-responder';

@ApiTags('reservations')
@ApiBearerAuth()
@Controller('reservations')
export class GetReservationController {
  constructor(private readonly responder: ReservationResponder) {}

  @Get(':id')
  @ApiZodResponse(200, reservationResponse)
  handle(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(uuid)) id: string,
  ) {
    return this.responder.respond(actor, id);
  }
}
