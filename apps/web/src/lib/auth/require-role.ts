import 'server-only';
import type { Role } from '@apex/contracts';
import { redirect } from 'next/navigation';
import { loginRedirect } from './middleware-decision';
import { safeNext } from './safe-next';
import { getSession, type Session } from './session';

/** Só caminhos internos seguem adiante (mesma régua do `next` do login). */
function internalPath(from: string | undefined): string | undefined {
  return from !== undefined && safeNext(from) === from ? from : undefined;
}

/**
 * Guarda de página (Server Component): devolve a sessão quando o papel basta. Sem sessão vai para o
 * login (o middleware já cobre as rotas protegidas; isto é a segunda linha). Papel insuficiente
 * vai para a página 403 com o que foi pedido em `from`, para ela poder dizer o que foi negado.
 * O Next não expõe o caminho atual a um Server Component, então quem chama informa `from`.
 */
export async function requireRole(roles: readonly Role[], from?: string): Promise<Session> {
  const path = internalPath(from);
  const session = await getSession();
  if (!session) redirect(path ? loginRedirect(path, false) : '/login');
  if (!roles.includes(session.role)) {
    redirect(path ? `/forbidden?${new URLSearchParams({ from: path }).toString()}` : '/forbidden');
  }
  return session;
}
