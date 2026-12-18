import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUser } from './authenticated-user';

export type RequestWithUser = Request & { user?: AuthenticatedUser };

/** O usuário que o JwtAuthGuard autenticou. Só use em rotas não públicas. */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const user = ctx.switchToHttp().getRequest<RequestWithUser>().user;
  if (!user) throw new Error('@CurrentUser() usado em rota sem autenticação.');
  return user;
});
