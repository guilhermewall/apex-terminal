'use server';

import { refreshBody } from '@apex/contracts';
import { cookies } from 'next/headers';
import { redirect, unstable_rethrow } from 'next/navigation';
import { z } from 'zod';
import { privateNoStore } from '@/lib/api/cache-policy';
import { apiFetch } from '@/lib/api/server';
import { clearedSessionCookies } from '@/lib/auth/session-cookies';
import { REFRESH_COOKIE } from '@/lib/auth/tokens';

/**
 * Logout (Server Action): revoga a sessão na API com o refresh token no corpo (POST /auth/logout é
 * público: o access pode já ter expirado) e apaga os dois cookies MESMO se a API falhar. Sair
 * nunca pode deixar a pessoa presa numa sessão por causa de um erro de rede.
 */
export async function logoutAction(): Promise<never> {
  const jar = await cookies();
  const body = refreshBody.safeParse({ refreshToken: jar.get(REFRESH_COOKIE)?.value });

  if (body.success) {
    try {
      await apiFetch('/auth/logout', {
        method: 'POST',
        body: body.data,
        schema: z.unknown(),
        ...privateNoStore(),
      });
    } catch (error) {
      unstable_rethrow(error);
      // Sem log do erro: ele não carrega o token, mas a sessão local acaba de qualquer jeito.
    }
  }

  for (const cookie of clearedSessionCookies()) jar.set(cookie.name, cookie.value, cookie.options);
  redirect('/login');
}
