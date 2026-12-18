import type { Role } from '@apex/contracts';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ForbiddenActionError } from '@/core/errors/forbidden-action.error';
import { DomainErrorHttpException } from '../domain-error-http.exception';
import { UnauthenticatedError } from './auth-errors';
import type { RequestWithUser } from './current-user.decorator';
import { ROLES_KEY } from './roles.decorator';

/** Roda depois do JwtAuthGuard. Rota com @Roles exige usuário autenticado com um dos roles. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;

    const user = context.switchToHttp().getRequest<RequestWithUser>().user;
    // @Public + @Roles combinados: sem usuário nunca passa.
    if (!user) throw new DomainErrorHttpException(new UnauthenticatedError());
    if (!roles.includes(user.role)) {
      throw new DomainErrorHttpException(new ForbiddenActionError());
    }
    return true;
  }
}
