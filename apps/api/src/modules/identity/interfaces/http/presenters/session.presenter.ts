import type { AuthTokensResponse } from '@apex/contracts';
import type { SessionTokens } from '@/modules/identity/domain/user/application/use-cases/session-tokens';
import { UserPresenter } from './user.presenter';

export class SessionPresenter {
  /** A API devolve os tokens no corpo; quem guarda em cookie httpOnly é o BFF (nunca a API). */
  static toHTTP(session: SessionTokens): AuthTokensResponse {
    return {
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      user: UserPresenter.toHTTP(session.user),
    };
  }
}
