import 'server-only';
import { meResponse } from '@apex/contracts';
import { unstable_rethrow } from 'next/navigation';
import { cache } from 'react';
import type { ShellUser } from '@/components/shell/user-identity';
import { privateNoStore } from '@/lib/api/cache-policy';
import { apiFetch } from '@/lib/api/server';
import { getSession } from './session';

/**
 * Quem está logado, para o shell (nome e papel, sem token: pode ir a Client Components). O nome vem
 * de /auth/me (o token pode estar desatualizado); `cache()` faz uma chamada por request, por mais
 * telas e headers que peçam. O papel é o da sessão, o mesmo que a API usa para autorizar. Se a API
 * falhar, o layout não cai: usa o nome do token.
 */
export const getShellUser = cache(async (): Promise<ShellUser | null> => {
  const session = await getSession();
  if (!session) return null;
  try {
    const me = await apiFetch('/auth/me', {
      schema: meResponse,
      accessToken: session.accessToken,
      ...privateNoStore(),
    });
    return { name: me.name, role: session.role };
  } catch (error) {
    unstable_rethrow(error);
    return { name: session.name ?? 'Sua conta', role: session.role };
  }
});
