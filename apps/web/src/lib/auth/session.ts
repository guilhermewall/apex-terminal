import 'server-only';
import type { Role } from '@apex/contracts';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { env } from '@/env';
import { ACCESS_COOKIE, verifyAccessToken } from './tokens';

/**
 * Sessão do servidor. `accessToken` é segredo: NUNCA passe a Session (nem o token) a um Client
 * Component, pois a serialização das props o enviaria ao navegador. Para a UI use `toSessionUser`.
 */
export type Session = { userId: string; role: Role; name?: string; accessToken: string };

/** A sessão sem o token: segura para props de Client Component. */
export type SessionUser = Omit<Session, 'accessToken'>;

export function toSessionUser({ accessToken: _token, ...user }: Session): SessionUser {
  return user;
}

/**
 * Sessão do request atual, lida do cookie `apex_at` e verificada. NÃO faz refresh: quem renova
 * é o middleware. `cache()` garante uma verificação por request.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const accessToken = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!accessToken) return null;
  const verified = await verifyAccessToken(accessToken, env.JWT_SECRET);
  if (!verified) return null;
  return {
    userId: verified.userId,
    role: verified.role,
    ...(verified.name !== undefined && { name: verified.name }),
    accessToken,
  };
});
