import { ErrorCode, type ListSlotsQuery, listSlotsQuery, slotResponse } from '@apex/contracts';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { ApiDomainErrors, ApiZodQuery, ApiZodResponse } from '@/infra/http/api-zod.decorators';
import { Public } from '@/infra/http/auth/public.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { ListAvailableSlotsUseCase } from '@/modules/slots/domain/slot/application/use-cases/list-available-slots.use-case';
import { SlotPresenter } from '../presenters/slot.presenter';

@ApiTags('slots')
@Controller('slots')
export class ListAvailableSlotsController {
  constructor(private readonly listAvailableSlots: ListAvailableSlotsUseCase) {}

  @Public()
  @Get()
  @ApiZodQuery(listSlotsQuery)
  @ApiZodResponse(200, z.array(slotResponse))
  @ApiDomainErrors(ErrorCode.VALIDATION_ERROR)
  async handle(@Query(new ZodValidationPipe(listSlotsQuery)) query: ListSlotsQuery) {
    const { items } = unwrap(await this.listAvailableSlots.execute(query));
    return items.map(({ slot, available }) => SlotPresenter.toAvailabilityHTTP(slot, available));
  }
}
