import { authTokensResponse, ErrorCode, type LoginBody, loginBody } from '@apex/contracts';
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiDomainErrors, ApiZodBody, ApiZodResponse } from '@/infra/http/api-zod.decorators';
import { LoginRateLimit } from '@/infra/http/auth-rate-limit.decorator';
import { Public } from '@/infra/http/auth/public.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { AuthenticateUserUseCase } from '@/modules/identity/domain/user/application/use-cases/authenticate-user.use-case';
import { SessionPresenter } from '../presenters/session.presenter';

@ApiTags('auth')
@Controller('auth')
export class LoginController {
  constructor(private readonly authenticateUser: AuthenticateUserUseCase) {}

  @Public()
  @LoginRateLimit()
  @Post('login')
  @HttpCode(200)
  @ApiZodBody(loginBody)
  @ApiZodResponse(200, authTokensResponse)
  @ApiDomainErrors(
    ErrorCode.VALIDATION_ERROR,
    ErrorCode.INVALID_CREDENTIALS,
    ErrorCode.RATE_LIMITED,
  )
  async handle(@Body(new ZodValidationPipe(loginBody)) body: LoginBody) {
    const session = unwrap(await this.authenticateUser.execute(body));
    return SessionPresenter.toHTTP(session);
  }
}
