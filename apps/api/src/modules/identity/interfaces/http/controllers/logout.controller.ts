import { type RefreshBody, refreshBody } from '@apex/contracts';
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiZodBody } from '@/infra/http/api-zod.decorators';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { ZodValidationPipe } from '@/infra/http/zod-validation.pipe';
import { RevokeSessionUseCase } from '@/modules/identity/domain/user/application/use-cases/revoke-session.use-case';

@ApiTags('auth')
@ApiBearerAuth()
@Controller('auth')
export class LogoutController {
  constructor(private readonly revokeSession: RevokeSessionUseCase) {}

  /** Idempotente: 200 mesmo com refresh token desconhecido, sem revelar se ele existia. */
  @Post('logout')
  @HttpCode(200)
  @ApiZodBody(refreshBody)
  @ApiResponse({ status: 200, description: 'Sessão encerrada (sem corpo).' })
  async handle(@Body(new ZodValidationPipe(refreshBody)) body: RefreshBody): Promise<void> {
    unwrap(await this.revokeSession.execute(body));
  }
}
