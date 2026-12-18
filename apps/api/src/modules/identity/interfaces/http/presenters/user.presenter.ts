import type { UserSummary } from '@apex/contracts';
import type { CurrentUser } from '@/modules/identity/domain/user/application/use-cases/get-current-user.use-case';

export class UserPresenter {
  /** Só id, nome, e-mail e role: nunca o hash da senha nem o googleId. */
  static toHTTP(user: CurrentUser): UserSummary {
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }
}
