import { ErrorCode, type SlotBoardQuery, slotBoardQuery, slotBoardResponse } from '@apex/contracts';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  ApiDomainErrors,
  ApiZodQuery,
  ApiZodResponse,
  AUTH_ERRORS,
} from '@/infra/http/api-zod.decorators';
import type { AuthenticatedUser } from '@/infra/http/auth/authenticated-user';
import { CurrentUser } from '@/infra/http/auth/current-user.decorator';
import { Roles } from '@/infra/http/auth/roles.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { GetSlotBoardUseCase } from '@/modules/slots/domain/slot/application/use-cases/get-slot-board.use-case';
import { SlotBoardPresenter } from '../presenters/slot-board.presenter';

@ApiTags('slots')
@ApiBearerAuth()
@Controller('slots')
export class GetSlotBoardController {
  constructor(private readonly getSlotBoard: GetSlotBoardUseCase) {}

  @Roles('ADMIN')
  @Get('board')
  @ApiZodQuery(slotBoardQuery)
  @ApiZodResponse(200, slotBoardResponse)
  @ApiDomainErrors(...AUTH_ERRORS, ErrorCode.FORBIDDEN_ACTION, ErrorCode.VALIDATION_ERROR)
  async handle(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(slotBoardQuery)) query: SlotBoardQuery,
  ) {
    const { board } = unwrap(await this.getSlotBoard.execute({ actor, date: query.date }));
    return SlotBoardPresenter.toHTTP(query.date, board);
  }
}
