import { ErrorCode, type RefreshBody, refreshBody } from '@apex/contracts';
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiDomainErrors, ApiZodBody } from '@/infra/http/api-zod.decorators';
import { AuthRateLimit } from '@/infra/http/auth-rate-limit.decorator';
import { Public } from '@/infra/http/auth/public.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { RevokeSessionUseCase } from '@/modules/identity/domain/user/application/use-cases/revoke-session.use-case';

@ApiTags('auth')
@Controller('auth')
export class LogoutController {
  constructor(private readonly revokeSession: RevokeSessionUseCase) {}

  // Desvio da spec 8.2 ("autenticado"): o refresh token no corpo é a credencial, e o logout
  // precisa encerrar a sessão mesmo com o access token já expirado (exigi-lo forçaria um refresh
  // que rotaciona a própria família que se quer revogar).
  /** Idempotente: 200 mesmo com refresh token desconhecido, sem revelar se ele existia. */
  @Public()
  @AuthRateLimit()
  @Post('logout')
  @HttpCode(200)
  @ApiZodBody(refreshBody)
  @ApiResponse({ status: 200, description: 'Sessão encerrada (sem corpo).' })
  @ApiDomainErrors(ErrorCode.VALIDATION_ERROR, ErrorCode.RATE_LIMITED)
  async handle(@Body(new ZodValidationPipe(refreshBody)) body: RefreshBody): Promise<void> {
    unwrap(await this.revokeSession.execute(body));
  }
}
