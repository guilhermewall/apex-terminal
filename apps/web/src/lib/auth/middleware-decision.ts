import { safeNext } from './safe-next';

/** Abaixo disso o access token é renovado antes de chegar à página (spec 10.3). */
export const REFRESH_THRESHOLD_SECONDS = 60;

export type Decision = { kind: 'next' } | { kind: 'refresh' } | { kind: 'redirect'; to: string };

export type DecideInput = {
  pathname: string;
  /** Query com "?" (como `URL.search`), ou "". */
  search: string;
  accessToken: string | undefined;
  refreshToken: string | undefined;
  /** Agora, em ms. */
  now: number;
  /** Verifica o access token (assinatura, iss, aud, exp); `null` quando inválido ou expirado. */
  verify: (token: string) => Promise<{ exp: number } | null>;
};

/**
 * `/api/admin`: as rotas do BFF das mutações do admin (Ruling R14) passam pelo refresh proativo,
 * como as Server Actions passavam (elas postavam em /admin). `/api/realtime`: o ticket do SSE
 * (Plano 4, R1), pelo mesmo motivo: a página aberta há mais de 15 min pede um ticket novo com a
 * sessão renovada. Quem decide sem sessão é a própria rota (JSON), não o redirect daqui: ver
 * `middleware-handler.ts`.
 */
const PROTECTED_PREFIXES = ['/reservations', '/admin', '/forbidden', '/api/admin', '/api/realtime'];

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** `/login?next=…`, com `reason=expired` quando havia uma sessão que acabou. */
export function loginRedirect(pathAndQuery: string, expired: boolean): string {
  const params = new URLSearchParams();
  if (expired) params.set('reason', 'expired');
  params.set('next', pathAndQuery);
  return `/login?${params.toString()}`;
}

/**
 * Decisão pura do middleware (sem I/O além do `verify` recebido). Quem chama `/auth/refresh` e
 * grava os cookies é o `middleware.ts`.
 * - Rotas protegidas: access válido por mais de 60 s segue; expirado, inválido ou perto de expirar
 *   com refresh presente pede refresh; sem nada, vai para o login.
 * - /login com sessão válida volta para o `next` (ou /reservations). Rotas públicas nunca renovam:
 *   gastar uma rotação na Home não serve para nada.
 */
export async function decideMiddleware(input: DecideInput): Promise<Decision> {
  const { pathname, search, accessToken, refreshToken, now, verify } = input;
  const verified = accessToken ? await verify(accessToken) : null;
  const remainingSeconds = verified ? verified.exp - now / 1000 : -1;

  if (pathname === '/login') {
    if (!verified || remainingSeconds <= 0) return { kind: 'next' };
    return { kind: 'redirect', to: safeNext(new URLSearchParams(search).get('next')) };
  }

  if (!isProtectedPath(pathname)) return { kind: 'next' };

  if (verified && remainingSeconds > REFRESH_THRESHOLD_SECONDS) return { kind: 'next' };
  if (refreshToken) return { kind: 'refresh' };
  if (verified && remainingSeconds > 0) return { kind: 'next' };
  return { kind: 'redirect', to: loginRedirect(`${pathname}${search}`, Boolean(accessToken)) };
}
