import { type CreateSlotBody, createSlotBody, ErrorCode, slotResponse } from '@apex/contracts';
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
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
import { CreateSlotUseCase } from '@/modules/slots/domain/slot/application/use-cases/create-slot.use-case';
import { SlotPresenter } from '../presenters/slot.presenter';

@ApiTags('slots')
@ApiBearerAuth()
@Controller('slots')
export class CreateSlotController {
  constructor(private readonly createSlot: CreateSlotUseCase) {}

  @Roles('ADMIN')
  @Post()
  @HttpCode(201)
  @ApiZodBody(createSlotBody)
  @ApiZodResponse(201, slotResponse)
  @ApiDomainErrors(
    ...AUTH_ERRORS,
    ErrorCode.FORBIDDEN_ACTION,
    ErrorCode.VALIDATION_ERROR,
    ErrorCode.RESOURCE_NOT_FOUND,
    ErrorCode.SLOT_IN_PAST,
    ErrorCode.SLOT_OVERLAP,
    ErrorCode.CONCURRENT_OPERATION,
  )
  async handle(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createSlotBody)) body: CreateSlotBody,
  ) {
    const { slot } = unwrap(
      await this.createSlot.execute({
        actor,
        resourceId: body.resourceId,
        startsAt: new Date(body.startsAt),
        endsAt: new Date(body.endsAt),
      }),
    );
    return SlotPresenter.toHTTP(slot);
  }
}
