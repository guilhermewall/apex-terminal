import { ErrorCode, publicSlotResponse } from '@apex/contracts';
import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { ApiDomainErrors, ApiZodResponse } from '@/infra/http/api-zod.decorators';
import { Public } from '@/infra/http/auth/public.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { GetPublicSlotUseCase } from '@/modules/slots/domain/slot/application/use-cases/get-public-slot.use-case';
import { SlotPresenter } from '../presenters/slot.presenter';

// Não é validado como UUID: um id que não é UUID é "slot não encontrado" (404), nunca 500. Só um
// id com mais de 100 caracteres é rejeitado antes da busca (422 VALIDATION_ERROR).
const slotId = z.string().min(1, { error: 'Informe o slot.' }).max(100, {
  error: 'Identificador longo demais.',
});

@ApiTags('slots')
@Controller('slots')
export class GetPublicSlotController {
  constructor(private readonly getPublicSlot: GetPublicSlotUseCase) {}

  /** Público: o login e a nova reserva mostram recurso e horário de um slot conhecido só pelo id. */
  @Public()
  @Get(':id')
  @ApiZodResponse(200, publicSlotResponse)
  @ApiDomainErrors(ErrorCode.VALIDATION_ERROR, ErrorCode.SLOT_NOT_FOUND)
  async handle(@Param('id', new ZodValidationPipe(slotId)) id: string) {
    return SlotPresenter.toPublicHTTP(unwrap(await this.getPublicSlot.execute({ slotId: id })));
  }
}
