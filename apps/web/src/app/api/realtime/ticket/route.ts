import { realtimeTicketResponseSchema } from '@apex/contracts';
import { cookies } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { env } from '@/env';
import { privateNoStore } from '@/lib/api/cache-policy';
import { isApiError } from '@/lib/api/errors';
import { isSameOrigin } from '@/lib/api/same-origin';
import { apiFetch } from '@/lib/api/server';
import { getSession } from '@/lib/auth/session';
import { REFRESH_COOKIE } from '@/lib/auth/tokens';

/**
 * Ticket do tempo real (Plano 4, Ruling R1: rota do BFF, não Server Action, como as mutações do
 * admin). O navegador nunca vê o access token: esta rota lê a sessão do cookie httpOnly, troca o
 * token por um ticket de uso único (30 s) na API e devolve só a URL do stream com o ticket. O
 * navegador abre o `EventSource` direto na API (`API_PUBLIC_URL`), sem passar pela Vercel.
 *
 * Respostas (sempre JSON, sem cache):
 * - 200 `{ ok: true, streamUrl }`;
 * - 403 `{ ok: false }`: o pedido não veio desta origem (CSRF);
 * - 401 `{ ok: false }`: não há sessão para renovar (nem o cookie de refresh). O cliente para;
 * - 503 `{ ok: false }`: todo o resto, e o cliente tenta de novo com o backoff. Inclui o access
 *   vencido (ou recusado pela API) com o cookie de refresh presente: o middleware passa por aqui
 *   antes (refresh proativo, sem redirect), mas com a API dormindo ou fora do ar (`unavailable`), ou
 *   com outra aba renovando (`rotated`), ele segue sem renovar. Um 401 aí desligaria o tempo real
 *   para sempre numa página aberta além dos 15 min do access; o próximo ticket passa de novo pelo
 *   middleware, que renova ou, com o refresh recusado, apaga os cookies (e então vem o 401).
 *
 * O pedido à API é uma tentativa só, com limite de 3 s: quem espera e repete é o backoff do
 * cliente. Com o limite padrão de 8 s, uma API dormindo (a conexão fica pendurada) esticava cada
 * tentativa e o cronograma de 1, 2, 4... s deixava de valer.
 */
type TicketResult = { ok: true; streamUrl: string } | { ok: false };

const TICKET_TIMEOUT_MS = 3_000;

const json = (body: TicketResult, status: number) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

function streamUrl(ticket: string): string {
  const url = new URL('/events/stream', env.API_PUBLIC_URL);
  url.searchParams.set('ticket', ticket);
  return url.toString();
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request.headers)) return json({ ok: false }, 403);

  /** Sem sessão válida agora: só desiste de vez se não houver o que renovar. */
  const notNow = async () => json({ ok: false }, (await cookies()).has(REFRESH_COOKIE) ? 503 : 401);

  const session = await getSession();
  if (!session) return notNow();

  try {
    const { ticket } = await apiFetch('/events/ticket', {
      method: 'POST',
      schema: realtimeTicketResponseSchema,
      accessToken: session.accessToken,
      timeoutMs: TICKET_TIMEOUT_MS,
      ...privateNoStore(),
    });
    return json({ ok: true, streamUrl: streamUrl(ticket) }, 200);
  } catch (error) {
    unstable_rethrow(error);
    if (isApiError(error) && error.status === 401) return notNow();
    return json({ ok: false }, 503);
  }
}
