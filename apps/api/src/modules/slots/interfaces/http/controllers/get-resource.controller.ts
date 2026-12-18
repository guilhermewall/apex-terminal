import { ErrorCode, resourceResponse } from '@apex/contracts';
import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { ApiDomainErrors, ApiZodResponse } from '@/infra/http/api-zod.decorators';
import { Public } from '@/infra/http/auth/public.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { GetResourceUseCase } from '@/modules/slots/domain/slot/application/use-cases/get-resource.use-case';
import { ResourcePresenter } from '../presenters/resource.presenter';

const idOrSlug = z
  .string()
  .min(1, { error: 'Informe o recurso.' })
  .max(100, { error: 'Identificador longo demais.' });

@ApiTags('resources')
@Controller('resources')
export class GetResourceController {
  constructor(private readonly getResource: GetResourceUseCase) {}

  /** `:id` aceita o UUID ou o slug (a página pública usa o slug). */
  @Public()
  @Get(':id')
  @ApiZodResponse(200, resourceResponse)
  @ApiDomainErrors(ErrorCode.VALIDATION_ERROR, ErrorCode.RESOURCE_NOT_FOUND)
  async handle(@Param('id', new ZodValidationPipe(idOrSlug)) id: string) {
    const { resource } = unwrap(await this.getResource.execute({ idOrSlug: id }));
    return ResourcePresenter.toHTTP(resource);
  }
}
