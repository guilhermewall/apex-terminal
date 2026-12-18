import { type NextRequest, NextResponse } from 'next/server';
import { decideMiddleware, loginRedirect } from './middleware-decision';
import type { MiddlewareEnv } from './middleware-env';
import { NETWORK_ERROR_PATH, REQUESTED_HEADER } from './network-error-route';
import { requestRefresh } from './refresh-session';
import {
  ROTATION_RETRY_COOKIE,
  clearedRotationRetryCookie,
  clearedSessionCookies,
  rewriteCookieHeader,
  sessionCookies,
} from './session-cookies';
import { ACCESS_COOKIE, REFRESH_COOKIE, cookieOptions, verifyAccessToken } from './tokens';

// Edge-safe: nada de `server-only` nem `@/env` (o middleware roda no edge runtime).

/** Igual à janela de tolerância de reuso da API (REFRESH_REUSE_GRACE_SECONDS). */
const ROTATION_RETRY_MAX_AGE = 10;

export type MiddlewareDeps = {
  env: MiddlewareEnv;
  fetch: typeof fetch;
  now: () => number;
};

/** Mesmo critério do apiFetch: `x-real-ip` (definido pela plataforma) e depois a 1ª entrada do XFF. */
function clientIp(req: NextRequest): string | undefined {
  const real = req.headers.get('x-real-ip')?.trim();
  return real || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || undefined;
}

const isNavigation = (req: NextRequest) => req.method === 'GET' || req.method === 'HEAD';

/**
 * Rotas do BFF que respondem JSON (`/api/...`): nunca recebem um redirect para o login nem a página
 * HTML de erro de rede. Elas seguem (com os cookies renovados, se deu) e respondem elas mesmas:
 * sem sessão, o login "expirado" no JSON; API fora do ar, o banner de rede.
 */
const isApiRoute = (pathname: string) => pathname.startsWith('/api/');

/**
 * Headers da requisição repassada, sem `x-apex-requested`: esse header só pode vir do próprio
 * middleware (no rewrite para /network-error). Vindo de fora, alguém escolheria o texto da tela.
 */
function forwardedHeaders(req: NextRequest): Headers {
  const headers = new Headers(req.headers);
  headers.delete(REQUESTED_HEADER);
  return headers;
}

/** Segue para a página sempre com os headers filtrados (override explícito). */
const passThrough = (req: NextRequest) =>
  NextResponse.next({ request: { headers: forwardedHeaders(req) } });

function redirectTo(req: NextRequest, to: string): NextResponse {
  return NextResponse.redirect(new URL(to, req.url));
}

/**
 * Middleware: verifica o JWT e é o ÚNICO ponto de refresh proativo (spec 10.3).
 * - Refresh ok: grava os cookies novos na resposta E reescreve o header `cookie` da requisição
 *   repassada, para que o Server Component do mesmo request já leia o access novo.
 * - REFRESH_TOKEN_ROTATED (outra aba renovou nos últimos 10 s): não desloga. Segue com o access
 *   que ainda vale; senão redireciona uma vez para a mesma URL, que chega com os cookies que o
 *   request concorrente gravou. Se na volta ainda for ROTATED, desiste para o login sem apagar
 *   nada (os cookies novos podem estar chegando).
 * - Refresh recusado: apaga os cookies e vai para /login?reason=expired&next=….
 * - API fora do ar: segue com o access atual, ou mostra a página de erro de rede.
 */
export async function handleMiddleware(
  req: NextRequest,
  deps: MiddlewareDeps,
): Promise<NextResponse> {
  const { pathname, search } = req.nextUrl;
  const accessToken = req.cookies.get(ACCESS_COOKIE)?.value || undefined;
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value || undefined;

  // Uma verificação por request, reaproveitada depois de um refresh que falhou.
  let verified: Promise<{ exp: number } | null> | undefined;
  const verify = (token: string) =>
    (verified ??= verifyAccessToken(token, deps.env.JWT_SECRET).then((v) => v && { exp: v.exp }));

  const decision = await decideMiddleware({
    pathname,
    search,
    accessToken,
    refreshToken,
    now: deps.now(),
    verify,
  });

  const api = isApiRoute(pathname);
  if (decision.kind === 'next') return passThrough(req);
  if (decision.kind === 'redirect') return api ? passThrough(req) : redirectTo(req, decision.to);

  const outcome = await requestRefresh({
    fetch: deps.fetch,
    env: deps.env,
    refreshToken: refreshToken!,
    clientIp: clientIp(req),
  });
  const accessStillValid = async () => {
    if (!accessToken) return false;
    const v = await verify(accessToken);
    return v !== null && v.exp * 1000 > deps.now();
  };
  const hadRetried = req.cookies.has(ROTATION_RETRY_COOKIE);
  const expiredLogin = () => loginRedirect(`${pathname}${search}`, true);

  switch (outcome.kind) {
    case 'ok': {
      const cookies = sessionCookies(outcome.tokens);
      const headers = forwardedHeaders(req);
      headers.set(
        'cookie',
        rewriteCookieHeader(req.headers.get('cookie'), {
          ...Object.fromEntries(cookies.map((c) => [c.name, c.value])),
          [ROTATION_RETRY_COOKIE]: null,
        }),
      );
      const res = NextResponse.next({ request: { headers } });
      for (const c of [...cookies, clearedRotationRetryCookie()]) {
        res.cookies.set(c.name, c.value, c.options);
      }
      return res;
    }

    case 'rotated': {
      if ((await accessStillValid()) || !isNavigation(req)) return passThrough(req);
      if (hadRetried) {
        const res = redirectTo(req, expiredLogin());
        const marker = clearedRotationRetryCookie();
        res.cookies.set(marker.name, marker.value, marker.options);
        return res;
      }
      const res = NextResponse.redirect(req.nextUrl.clone());
      res.cookies.set(ROTATION_RETRY_COOKIE, '1', cookieOptions(ROTATION_RETRY_MAX_AGE));
      return res;
    }

    case 'invalid': {
      const res = api ? passThrough(req) : redirectTo(req, expiredLogin());
      for (const c of clearedSessionCookies()) res.cookies.set(c.name, c.value, c.options);
      return res;
    }

    case 'unavailable': {
      if (api || (await accessStillValid())) return passThrough(req);
      const headers = forwardedHeaders(req);
      headers.set(REQUESTED_HEADER, `${req.method} ${pathname}`);
      return NextResponse.rewrite(new URL(NETWORK_ERROR_PATH, req.url), {
        status: 503,
        request: { headers },
      });
    }
  }
}
