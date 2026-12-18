import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/app-shell';
import { getShellUser } from '@/lib/auth/current-user';

/**
 * Área autenticada: menu lateral por papel no desktop; no celular cada tela traz o próprio topo.
 * O middleware já manda quem não tem sessão para o login; o redirect aqui é a segunda linha.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getShellUser();
  if (!user) redirect('/login');
  return <AppShell user={user}>{children}</AppShell>;
}
