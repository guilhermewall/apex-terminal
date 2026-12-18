import type { Metadata } from 'next';
import { NotFoundTicket } from '@/components/errors/not-found-ticket';
import { AppShell } from '@/components/shell/app-shell';
import { getShellUser } from '@/lib/auth/current-user';

export const metadata: Metadata = { title: 'Página não encontrada', robots: { index: false } };

/**
 * Endereço que não existe. Com sessão, aparece dentro do shell (como no ErrorPage.dc.html, que
 * mostra o menu lateral); sem sessão, a mesma tela avulsa.
 */
export default async function NotFound() {
  const user = await getShellUser();
  if (user) {
    return (
      <AppShell user={user}>
        <NotFoundTicket />
      </AppShell>
    );
  }
  return (
    <main className="flex min-h-dvh flex-col bg-canvas text-ink">
      <NotFoundTicket />
    </main>
  );
}
