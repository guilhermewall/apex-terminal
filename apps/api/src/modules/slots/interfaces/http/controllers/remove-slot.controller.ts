import { ErrorCode, uuid } from '@apex/contracts';
import { Controller, Delete, HttpCode, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiDomainErrors, AUTH_ERRORS } from '@/infra/http/api-zod.decorators';
import type { AuthenticatedUser } from '@/infra/http/auth/authenticated-user';
import { CurrentUser } from '@/infra/http/auth/current-user.decorator';
import { Roles } from '@/infra/http/auth/roles.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { RemoveSlotUseCase } from '@/modules/slots/domain/slot/application/use-cases/remove-slot.use-case';

@ApiTags('slots')
@ApiBearerAuth()
@Controller('slots')
export class RemoveSlotController {
  constructor(private readonly removeSlot: RemoveSlotUseCase) {}

  @Roles('ADMIN')
  @Delete(':id')
  @HttpCode(204)
  @ApiResponse({ status: 204, description: 'Slot removido (remoção lógica), sem corpo.' })
  @ApiDomainErrors(
    ...AUTH_ERRORS,
    ErrorCode.FORBIDDEN_ACTION,
    ErrorCode.VALIDATION_ERROR,
    ErrorCode.SLOT_NOT_FOUND,
    ErrorCode.SLOT_HAS_RESERVATIONS,
    ErrorCode.CONCURRENT_OPERATION,
  )
  async handle(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(uuid)) id: string,
  ): Promise<void> {
    unwrap(await this.removeSlot.execute({ actor, slotId: id }));
  }
}
