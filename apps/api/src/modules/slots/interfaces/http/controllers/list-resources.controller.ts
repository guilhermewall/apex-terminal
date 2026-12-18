import { resourceResponse } from '@apex/contracts';
import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { ApiZodResponse } from '@/infra/http/api-zod.decorators';
import { Public } from '@/infra/http/auth/public.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ListResourcesUseCase } from '@/modules/slots/domain/slot/application/use-cases/list-resources.use-case';
import { ResourcePresenter } from '../presenters/resource.presenter';

@ApiTags('resources')
@Controller('resources')
export class ListResourcesController {
  constructor(private readonly listResources: ListResourcesUseCase) {}

  @Public()
  @Get()
  @ApiZodResponse(200, z.array(resourceResponse))
  async handle() {
    const { resources } = unwrap(await this.listResources.execute({}));
    return resources.map((resource) => ResourcePresenter.toHTTP(resource));
  }
}
