import type { Metadata } from 'next';
import { ErrorTicket } from '@/components/errors/error-ticket';
import { getShellUser } from '@/lib/auth/current-user';
import { safeNext } from '@/lib/auth/safe-next';
import { logoutAction } from '../logout-action';

export const metadata: Metadata = { title: 'Sem permissão', robots: { index: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const MAX_SHOWN = 120;

/** Nome da ação negada para o canhoto ("Ação pedida"); fora das conhecidas, o próprio caminho. */
function describeRequest(from: string | undefined): string | undefined {
  if (!from || from.length > MAX_SHOWN || safeNext(from) !== from) return undefined;
  const path = from.split(/[?#]/)[0]!;
  if (path === '/reservations/new') return 'Nova reserva';
  if (path === '/admin/slots' || path.startsWith('/admin/slots/')) return 'Slots';
  return from;
}

/**
 * Página 403 (ErrorPage.dc.html, tweak `tipo=403`): destino do `requireRole` quando o papel não
 * basta. "Entrar com outra conta" encerra a sessão (Server Action) e leva ao login; um link direto
 * para /login voltaria para cá, porque o middleware devolve quem já tem sessão.
 */
export default async function ForbiddenPage({ searchParams }: { searchParams: SearchParams }) {
  const raw = (await searchParams).from;
  const requested = describeRequest(Array.isArray(raw) ? raw[0] : raw);
  const user = await getShellUser();
  // O texto do protótipo fala com o VIEWER das reservas; na área de slots, o texto fala de slots.
  const slots = requested === 'Slots';
  const body =
    user?.role === 'AGENT'
      ? 'Seu acesso é de agente. A gestão de slots fica com os administradores do terminal.'
      : slots
        ? 'Seu acesso é de leitura. A gestão de slots fica com os administradores do terminal.'
        : undefined;

  return (
    <ErrorTicket
      kind="403"
      {...(requested !== undefined && { requested })}
      {...(body !== undefined && { body })}
      actions={[
        { kind: 'link', label: 'Voltar às reservas', href: '/reservations' },
        { kind: 'form', label: 'Entrar com outra conta', action: logoutAction },
      ]}
    />
  );
}
