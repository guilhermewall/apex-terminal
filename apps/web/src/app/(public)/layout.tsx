import type { ReactNode } from 'react';
import { PublicShell } from '@/components/public/public-shell';
import { swaggerUrl } from '@/components/public/public-footer';
import { env } from '@/env';
import { getSession } from '@/lib/auth/session';

/**
 * Páginas públicas (sem conta): a Home e, na Tarefa 5, a galeria do recurso. A sessão só decide
 * o link da conta ("Entrar" ou "Minhas reservas"); `getSession` só verifica, nunca renova (o
 * middleware não cobre estas rotas), então um token expirado conta como visitante.
 */
export default async function PublicLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  return (
    <PublicShell signedIn={session !== null} apiDocsUrl={swaggerUrl(env.API_URL)}>
      {children}
    </PublicShell>
  );
}
