import { authTokensResponse, ErrorCode, type RefreshBody, refreshBody } from '@apex/contracts';
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiDomainErrors, ApiZodBody, ApiZodResponse } from '@/infra/http/api-zod.decorators';
import { AuthRateLimit } from '@/infra/http/auth-rate-limit.decorator';
import { Public } from '@/infra/http/auth/public.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { RefreshSessionUseCase } from '@/modules/identity/domain/user/application/use-cases/refresh-session.use-case';
import { SessionPresenter } from '../presenters/session.presenter';

@ApiTags('auth')
@Controller('auth')
export class RefreshSessionController {
  constructor(private readonly refreshSession: RefreshSessionUseCase) {}

  @Public()
  @AuthRateLimit()
  @Post('refresh')
  @HttpCode(200)
  @ApiZodBody(refreshBody)
  @ApiZodResponse(200, authTokensResponse)
  @ApiDomainErrors(
    ErrorCode.VALIDATION_ERROR,
    ErrorCode.INVALID_REFRESH_TOKEN,
    ErrorCode.REFRESH_TOKEN_ROTATED,
    ErrorCode.RATE_LIMITED,
  )
  async handle(@Body(new ZodValidationPipe(refreshBody)) body: RefreshBody) {
    const session = unwrap(await this.refreshSession.execute(body));
    return SessionPresenter.toHTTP(session);
  }
}
