import { realtimeTicketResponseSchema } from '@apex/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';

/*
 * Rota do BFF que troca a sessão (cookie httpOnly) por um ticket de uso único do SSE (Ruling R1).
 * O navegador recebe só a URL do stream com o ticket, nunca o access token.
 */
const { apiFetch, getSession, jar } = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  getSession: vi.fn(),
  jar: new Set<string>(),
}));
vi.mock('@/lib/api/server', () => ({ apiFetch }));
vi.mock('@/lib/auth/session', () => ({ getSession }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ has: (name: string) => jar.has(name) }),
}));
vi.mock('@/env', () => ({
  env: { API_URL: 'http://api.interna:3333', API_PUBLIC_URL: 'https://api.apex.test/' },
}));

import { config } from '@/middleware';
import { isProtectedPath } from '@/lib/auth/middleware-decision';
import { POST } from './route';

const SESSION = { userId: 'u1', role: 'AGENT', accessToken: 'access-secreto' };
const SAME = { 'sec-fetch-site': 'same-origin' };

const call = (headers: Record<string, string> = SAME) =>
  POST(new Request('http://web.test/api/realtime/ticket', { method: 'POST', headers }));

beforeEach(() => {
  jar.clear();
  jar.add('apex_at');
  jar.add('apex_rt');
  apiFetch.mockReset();
  getSession.mockReset();
  getSession.mockResolvedValue(SESSION);
  apiFetch.mockResolvedValue({ ticket: 'tk+/=1', expiresAt: '2026-12-18T12:00:30.000Z' });
});

describe('POST /api/realtime/ticket', () => {
  it('devolve a URL do stream montada com API_PUBLIC_URL e o ticket, sem cache', async () => {
    const res = await call();

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({
      ok: true,
      streamUrl: 'https://api.apex.test/events/stream?ticket=tk%2B%2F%3D1',
    });
  });

  it('pede o ticket à API com o token da sessão e sem cache compartilhado', async () => {
    await call();

    expect(apiFetch).toHaveBeenCalledWith('/events/ticket', {
      method: 'POST',
      schema: realtimeTicketResponseSchema,
      accessToken: 'access-secreto',
      cache: 'no-store',
      // Uma tentativa curta: quem espera e tenta de novo é o backoff do cliente.
      timeoutMs: 3000,
    });
  });

  it('nunca devolve o access token', async () => {
    const text = await (await call()).text();
    expect(text).not.toContain('access-secreto');
  });

  it('403 quando o pedido não veio desta origem (e não chama a API)', async () => {
    const res = await call({ 'sec-fetch-site': 'cross-site' });

    expect(res.status).toBe(403);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ ok: false });
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('401 { ok: false } sem nenhum cookie de sessão: não há o que renovar (e não chama a API)', async () => {
    jar.clear();
    getSession.mockResolvedValue(null);
    const res = await call();

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ ok: false });
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('access vencido ou ausente com o cookie de refresh: 503 (o middleware não conseguiu renovar agora; o cliente tenta de novo)', async () => {
    jar.delete('apex_at');
    getSession.mockResolvedValue(null);
    const res = await call();

    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ ok: false });
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('a API recusa o token: 503 se há refresh para tentar, 401 se não há', async () => {
    apiFetch.mockRejectedValue(
      new ApiError({ status: 401, code: 'UNAUTHENTICATED', message: 'x' }),
    );
    expect((await call()).status).toBe(503);

    jar.delete('apex_rt');
    const res = await call();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ ok: false });
  });

  it.each([
    ['API fora do ar', new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' })],
    ['limite de pedidos', new ApiError({ status: 429, code: 'RATE_LIMITED', message: 'x' })],
  ])('503 { ok: false } em %s: o cliente tenta de novo com o backoff', async (_name, error) => {
    apiFetch.mockRejectedValue(error);
    const res = await call();

    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ ok: false });
  });

  it('o middleware cobre /api/realtime (refresh proativo, sem redirect HTML)', () => {
    const patterns = config.matcher.map((m) => new RegExp(`^${m.replace(/:path\*/g, '.*')}$`));

    expect(patterns.some((p) => p.test('/api/realtime/ticket'))).toBe(true);
    expect(isProtectedPath('/api/realtime/ticket')).toBe(true);
  });
});
