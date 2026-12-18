import { realtimeTicketResponseSchema } from '@apex/contracts';
import { unstable_rethrow } from 'next/navigation';
import { env } from '@/env';
import { privateNoStore } from '@/lib/api/cache-policy';
import { isApiError } from '@/lib/api/errors';
import { isSameOrigin } from '@/lib/api/same-origin';
import { apiFetch } from '@/lib/api/server';
import { getSession } from '@/lib/auth/session';

/**
 * Ticket do tempo real (Plano 4, Ruling R1: rota do BFF, não Server Action, como as mutações do
 * admin). O navegador nunca vê o access token: esta rota lê a sessão do cookie httpOnly, troca o
 * token por um ticket de uso único (30 s) na API e devolve só a URL do stream com o ticket. O
 * navegador abre o `EventSource` direto na API (`API_PUBLIC_URL`), sem passar pela Vercel.
 *
 * Respostas (sempre JSON, sem cache):
 * - 200 `{ ok: true, streamUrl }`;
 * - 403 `{ ok: false }`: o pedido não veio desta origem (CSRF);
 * - 401 `{ ok: false }`: sem sessão, ou a API recusou o token. O cliente para de tentar;
 * - 503 `{ ok: false }`: a API não respondeu ou recusou por outro motivo (limite, fora do ar). O
 *   cliente tenta de novo com o backoff.
 * O middleware passa por aqui antes (refresh proativo), sem redirecionar para o login.
 */
type TicketResult = { ok: true; streamUrl: string } | { ok: false };

const json = (body: TicketResult, status: number) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

function streamUrl(ticket: string): string {
  const url = new URL('/events/stream', env.API_PUBLIC_URL);
  url.searchParams.set('ticket', ticket);
  return url.toString();
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request.headers)) return json({ ok: false }, 403);

  const session = await getSession();
  if (!session) return json({ ok: false }, 401);

  try {
    const { ticket } = await apiFetch('/events/ticket', {
      method: 'POST',
      schema: realtimeTicketResponseSchema,
      accessToken: session.accessToken,
      ...privateNoStore(),
    });
    return json({ ok: true, streamUrl: streamUrl(ticket) }, 200);
  } catch (error) {
    unstable_rethrow(error);
    if (isApiError(error) && error.status === 401) return json({ ok: false }, 401);
    return json({ ok: false }, 503);
  }
}
