import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/app-shell';
import { getShellUser } from '@/lib/auth/current-user';

/**
 * Área autenticada: menu lateral por papel no desktop; no celular cada tela traz o próprio topo.
 * O middleware já manda quem não tem sessão para o login (com `next`); o redirect aqui é a segunda
 * linha, para a sessão que some no meio do pedido. Um layout não conhece o caminho pedido, então
 * não há `next`; `reason=expired` é o mesmo aviso que o middleware usa quando a sessão acaba.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getShellUser();
  if (!user) redirect('/login?reason=expired');
  return <AppShell user={user}>{children}</AppShell>;
}
