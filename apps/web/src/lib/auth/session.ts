import 'server-only';
import type { Role } from '@apex/contracts';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { env } from '@/env';
import { ACCESS_COOKIE, verifyAccessToken } from './tokens';

export type Session = { userId: string; role: Role; name?: string; accessToken: string };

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
