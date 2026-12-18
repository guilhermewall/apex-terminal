import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DomainErrorHttpException } from '../domain-error-http.exception';
import { UnauthenticatedError } from './auth-errors';
import type { RequestWithUser } from './current-user.decorator';
import { JwtVerifier } from './jwt-verifier';
import { IS_PUBLIC_KEY } from './public.decorator';

const BEARER = /^Bearer (\S+)$/i;

/** Guard global: toda rota exige Bearer válido, salvo as marcadas com @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: JwtVerifier,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const match = BEARER.exec(request.headers.authorization ?? '');
    if (!match?.[1]) throw new DomainErrorHttpException(new UnauthenticatedError());

    request.user = await this.verifier.verify(match[1]);
    return true;
  }
}
