import type { ReactNode } from 'react';
import { SideNav } from './nav';
import type { ShellUser } from './user-identity';

/**
 * Shell autenticado (Reservations/Detail/NewReservation.dc.html): menu lateral de 236px e o
 * conteúdo em `<main>` ao lado, no fundo #F4F6FA. No protótipo a nav (flex 1 1 236px) desce para
 * cima do conteúdo quando não cabe; aqui, abaixo de md (768px), ela some e cada tela mostra o
 * próprio topo do celular (MobileList, MobileDetail, MobileError).
 */
export function AppShell({ user, children }: { user: ShellUser; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh bg-canvas text-ink">
      <SideNav user={user} />
      <main className="flex min-w-0 flex-1 flex-col">{children}</main>
    </div>
  );
}
