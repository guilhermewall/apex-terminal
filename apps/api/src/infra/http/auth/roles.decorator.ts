import type { Role } from '@apex/contracts';
import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'apex:roles';

/** Restringe a rota aos roles listados. Sem o decorator, qualquer usuário autenticado entra. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
