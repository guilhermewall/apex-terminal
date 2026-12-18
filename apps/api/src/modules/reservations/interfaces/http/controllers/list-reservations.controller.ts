import {
  ErrorCode,
  type ListReservationsQuery,
  listReservationsQuery,
  paginated,
  reservationResponse,
} from '@apex/contracts';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { DateProvider } from '@/core/ports/date-provider';
import {
  ApiDomainErrors,
  ApiZodQuery,
  ApiZodResponse,
  AUTH_ERRORS,
} from '@/infra/http/api-zod.decorators';
import type { AuthenticatedUser } from '@/infra/http/auth/authenticated-user';
import { CurrentUser } from '@/infra/http/auth/current-user.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { ListReservationsUseCase } from '@/modules/reservations/domain/reservation/application/use-cases/list-reservations.use-case';
import { ReservationPresenter } from '../presenters/reservation.presenter';

@ApiTags('reservations')
@ApiBearerAuth()
@Controller('reservations')
export class ListReservationsController {
  constructor(
    private readonly listReservations: ListReservationsUseCase,
    private readonly dates: DateProvider,
  ) {}

  @Get()
  @ApiZodQuery(listReservationsQuery)
  @ApiZodResponse(200, paginated(reservationResponse))
  @ApiDomainErrors(...AUTH_ERRORS, ErrorCode.VALIDATION_ERROR)
  async handle(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(listReservationsQuery)) query: ListReservationsQuery,
  ) {
    const { items, total, page, pageSize } = unwrap(
      await this.listReservations.execute({ actor, ...query }),
    );
    const now = this.dates.now();
    return {
      data: items.map((details) => ReservationPresenter.toHttp(details, actor, now)),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }
}
