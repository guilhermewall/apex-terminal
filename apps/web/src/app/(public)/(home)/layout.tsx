import type { ReactNode } from 'react';
import { PublicShell } from '@/components/public/public-shell';
import { swaggerUrl } from '@/components/public/public-footer';
import { env } from '@/env';
import { getSession } from '@/lib/auth/session';

/**
 * Casca da Home pública (grupo `(home)`, a URL continua `/`): rodapé navy e fundo do app. A
 * galeria do recurso (`(public)/resources/[slug]`) fica fora deste grupo de propósito: o
 * protótipo dela não tem cabeçalho nem rodapé públicos, só o "Fechar" (ResourceGallery.dc.html).
 * A sessão só decide o link da conta ("Entrar" ou "Minhas reservas"); `getSession` só verifica,
 * nunca renova (o middleware não cobre estas rotas), então um token expirado conta como
 * visitante.
 */
export default async function PublicLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  return (
    <PublicShell signedIn={session !== null} apiDocsUrl={swaggerUrl(env.API_URL)}>
      {children}
    </PublicShell>
  );
}
