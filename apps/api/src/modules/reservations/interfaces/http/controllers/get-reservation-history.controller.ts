import { ErrorCode, reservationHistoryResponse, uuid } from '@apex/contracts';
import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiDomainErrors, ApiZodResponse, AUTH_ERRORS } from '@/infra/http/api-zod.decorators';
import type { AuthenticatedUser } from '@/infra/http/auth/authenticated-user';
import { CurrentUser } from '@/infra/http/auth/current-user.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { GetReservationHistoryUseCase } from '@/modules/reservations/domain/reservation/application/use-cases/get-reservation-history.use-case';
import { ReservationHistoryPresenter } from '../presenters/reservation-history.presenter';

@ApiTags('reservations')
@ApiBearerAuth()
@Controller('reservations')
export class GetReservationHistoryController {
  constructor(private readonly getHistory: GetReservationHistoryUseCase) {}

  @Get(':id/history')
  @ApiZodResponse(200, reservationHistoryResponse)
  @ApiDomainErrors(...AUTH_ERRORS, ErrorCode.VALIDATION_ERROR, ErrorCode.RESERVATION_NOT_FOUND)
  async handle(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(uuid)) id: string,
  ) {
    const { entries } = unwrap(await this.getHistory.execute({ actor, reservationId: id }));
    return ReservationHistoryPresenter.toHttp(entries);
  }
}
