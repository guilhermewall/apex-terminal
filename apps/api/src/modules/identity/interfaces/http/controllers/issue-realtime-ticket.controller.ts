import { realtimeTicketResponseSchema } from '@apex/contracts';
import { Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiDomainErrors, ApiZodResponse, AUTH_ERRORS } from '@/infra/http/api-zod.decorators';
import type { AuthenticatedUser } from '@/infra/http/auth/authenticated-user';
import { CurrentUser } from '@/infra/http/auth/current-user.decorator';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { IssueRealtimeTicketUseCase } from '@/modules/identity/domain/user/application/use-cases/issue-realtime-ticket.use-case';
import { RealtimeTicketPresenter } from '../presenters/realtime-ticket.presenter';

@ApiTags('events')
@ApiBearerAuth()
@Controller('events')
export class IssueRealtimeTicketController {
  constructor(private readonly issueRealtimeTicket: IssueRealtimeTicketUseCase) {}

  /** Qualquer papel autenticado: o ticket troca o access token por um stream SSE de 30 s de prazo. */
  @Post('ticket')
  @ApiZodResponse(201, realtimeTicketResponseSchema)
  @ApiDomainErrors(...AUTH_ERRORS)
  async handle(@CurrentUser() actor: AuthenticatedUser) {
    const issued = unwrap(
      await this.issueRealtimeTicket.execute({ userId: actor.userId, role: actor.role }),
    );
    return RealtimeTicketPresenter.toHTTP(issued);
  }
}
