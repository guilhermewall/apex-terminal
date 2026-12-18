import type { NextRequest } from 'next/server';
import { handleMiddleware } from '@/lib/auth/middleware-handler';
import { type MiddlewareEnv, readMiddlewareEnv } from '@/lib/auth/middleware-env';

// Edge runtime: NÃO importar `@/env` (server-only). O ambiente do middleware é lido e validado
// à parte, só com as chaves que ele usa.
let env: MiddlewareEnv | undefined;

export function middleware(req: NextRequest) {
  env ??= readMiddlewareEnv(process.env);
  return handleMiddleware(req, { env, fetch, now: Date.now });
}

export const config = {
  // Áreas autenticadas e o login (que devolve quem já tem sessão para o `next`). A Home e os
  // assets nunca passam por aqui: não há o que proteger nem motivo para gastar uma rotação.
  // /network-error passa por aqui só para perder um `x-apex-requested` vindo de fora.
  // /api/admin: as rotas do BFF das mutações do admin (refresh proativo, sem redirect).
  // /api/realtime: o ticket do SSE (mesmo tratamento: renova a sessão, responde JSON).
  matcher: [
    '/reservations/:path*',
    '/admin/:path*',
    '/api/admin/:path*',
    '/api/realtime/:path*',
    '/forbidden',
    '/login',
    '/network-error',
  ],
};
