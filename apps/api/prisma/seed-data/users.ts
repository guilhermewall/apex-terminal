import type { Role } from '@apex/contracts';
import { deterministicUuid } from './ids';

/** Senha comum a todos os usuários do seed (documentada no README). */
export const SEED_PASSWORD = 'Apex@2026!';

export interface SeedUser {
  key: 'admin' | 'agent' | 'agent2' | 'viewer';
  id: string;
  name: string;
  /** Sempre em minúsculas (é a identidade de login). */
  email: string;
  role: Role;
}

const user = (key: SeedUser['key'], name: string, email: string, role: Role): SeedUser => ({
  key,
  id: deterministicUuid(`user:${email}`),
  name,
  email,
  role,
});

export const SEED_USERS: readonly SeedUser[] = [
  user('admin', 'Helena Duarte', 'admin@apex.dev', 'ADMIN'),
  user('agent', 'Marina Alves', 'agent@apex.dev', 'AGENT'),
  user('agent2', 'Rafael Costa', 'agent2@apex.dev', 'AGENT'),
  user('viewer', 'Lucas Prado', 'viewer@apex.dev', 'VIEWER'),
];

export const userByKey = (key: SeedUser['key']): SeedUser => {
  const found = SEED_USERS.find((u) => u.key === key);
  if (!found) throw new Error(`Usuário de seed desconhecido: ${key}`);
  return found;
};
