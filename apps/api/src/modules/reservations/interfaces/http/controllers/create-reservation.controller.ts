import {
  type CreateReservationBody,
  createReservationBody,
  ErrorCode,
  reservationResponse,
} from '@apex/contracts';
import { Body, Controller, HttpCode, Post, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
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
import { CreateReservationUseCase } from '@/modules/reservations/domain/reservation/application/use-cases/create-reservation.use-case';
import { IdempotencyInterceptor } from '../idempotency/idempotency.interceptor';
import { ReservationResponder } from '../reservation-responder';

@ApiTags('reservations')
@ApiBearerAuth()
@Controller('reservations')
export class CreateReservationController {
  constructor(
    private readonly createReservation: CreateReservationUseCase,
    private readonly responder: ReservationResponder,
  ) {}

  @Roles('AGENT', 'ADMIN')
  @Post()
  @HttpCode(201)
  @UseInterceptors(IdempotencyInterceptor)
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description:
      'De 8 a 128 caracteres [A-Za-z0-9_-]. Repetir a chave com o mesmo corpo devolve a resposta guardada (header Idempotent-Replayed: true); com outro corpo, 422 IDEMPOTENCY_KEY_REUSED. Vale 24h.',
  })
  @ApiZodBody(createReservationBody)
  @ApiZodResponse(201, reservationResponse)
  @ApiDomainErrors(
    ...AUTH_ERRORS,
    ErrorCode.FORBIDDEN_ACTION,
    ErrorCode.VALIDATION_ERROR,
    ErrorCode.SLOT_NOT_FOUND,
    ErrorCode.RESOURCE_NOT_FOUND,
    ErrorCode.SLOT_NOT_AVAILABLE,
    ErrorCode.SLOT_ALREADY_STARTED,
    ErrorCode.PARTY_SIZE_REQUIRED,
    ErrorCode.PARTY_SIZE_EXCEEDS_CAPACITY,
    ErrorCode.IDEMPOTENCY_KEY_REUSED,
    ErrorCode.CONCURRENT_OPERATION,
  )
  async handle(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createReservationBody)) body: CreateReservationBody,
  ) {
    const { reservation } = unwrap(await this.createReservation.execute({ actor, ...body }));
    return this.responder.respond(actor, reservation.id.toString());
  }
}
