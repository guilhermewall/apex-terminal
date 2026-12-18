import { meResponse } from '@apex/contracts';
import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiDomainErrors, ApiZodResponse, AUTH_ERRORS } from '@/infra/http/api-zod.decorators';
import type { AuthenticatedUser } from '@/infra/http/auth/authenticated-user';
import { CurrentUser } from '@/infra/http/auth/current-user.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { GetCurrentUserUseCase } from '@/modules/identity/domain/user/application/use-cases/get-current-user.use-case';
import { UserPresenter } from '../presenters/user.presenter';

@ApiTags('auth')
@ApiBearerAuth()
@Controller('auth')
export class GetMeController {
  constructor(private readonly getCurrentUser: GetCurrentUserUseCase) {}

  /** UserNotFound (token válido de usuário removido) já carrega o code UNAUTHENTICATED: vira 401. */
  @Get('me')
  @ApiZodResponse(200, meResponse)
  @ApiDomainErrors(...AUTH_ERRORS)
  async handle(@CurrentUser() actor: AuthenticatedUser) {
    const user = unwrap(await this.getCurrentUser.execute({ userId: actor.userId }));
    return UserPresenter.toHTTP(user);
  }
}
