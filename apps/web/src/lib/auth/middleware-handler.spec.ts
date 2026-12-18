// @vitest-environment node
// jose compara Uint8Array por realm; no jsdom a chave de teste seria recusada.
import { SignJWT } from 'jose';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleMiddleware, type MiddlewareDeps } from './middleware-handler';

const env = {
  API_URL: 'http://api.test',
  JWT_SECRET: 'j'.repeat(32),
  BFF_SHARED_SECRET: 'b'.repeat(32),
};
const USER_ID = '0b5f2c4e-8a5f-4c1e-9a53-1c0f6a2d7e11';
const nowSec = () => Math.floor(Date.now() / 1000);

const sign = (expiresInSeconds: number) =>
  new SignJWT({ role: 'AGENT', name: 'Ana' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(USER_ID)
    .setIssuer('apex-api')
    .setAudience('apex-api:access')
    .setIssuedAt(nowSec() - 900)
    .setExpirationTime(nowSec() + expiresInSeconds)
    .sign(new TextEncoder().encode(env.JWT_SECRET));

const fetchMock = vi.fn<typeof fetch>();
const deps = (): MiddlewareDeps => ({ env, fetch: fetchMock, now: () => Date.now() });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const apiError = (status: number, code: string) =>
  json({ statusCode: status, code, message: 'Mensagem.' }, status);
const tokensBody = async () => ({
  accessToken: await sign(900),
  refreshToken: 'new-rt',
  user: { id: USER_ID, name: 'Ana', email: 'agent@apex.dev', role: 'AGENT' },
});

function request(
  path: string,
  cookies: Record<string, string>,
  init: { method?: string; headers?: Record<string, string> } = {},
) {
  const cookie = Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
  return new NextRequest(new URL(path, 'http://web.test'), {
    method: init.method ?? 'GET',
    headers: {
      ...(cookie && { cookie }),
      'x-forwarded-for': '203.0.113.7, 10.0.0.1',
      'x-other': 'keep',
      ...init.headers,
    },
  });
}

/** Header `cookie` que o Next repassa à página (NextResponse.next({ request: { headers } })). */
const forwardedCookie = (res: Response) => res.headers.get('x-middleware-request-cookie');
const location = (res: Response) => res.headers.get('location');
const setCookie = (res: Response) => res.headers.get('set-cookie') ?? '';

beforeEach(() => fetchMock.mockReset());

describe('handleMiddleware: decisões sem refresh', () => {
  it('rota protegida sem cookie vai para o login com next', async () => {
    const res = await handleMiddleware(request('/reservations?date=2026-12-17', {}), deps());
    expect(res.status).toBe(307);
    expect(location(res)).toBe('http://web.test/login?next=%2Freservations%3Fdate%3D2026-12-17');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('access válido segue sem chamar a API nem mexer nos cookies', async () => {
    const res = await handleMiddleware(
      request('/reservations', { apex_at: await sign(600), apex_rt: 'rt' }),
      deps(),
    );
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(setCookie(res)).toBe('');
  });
});

describe('handleMiddleware: refresh com sucesso (Foco 1)', () => {
  it('grava os cookies novos na resposta E reescreve o cookie da requisição repassada', async () => {
    const body = await tokensBody();
    fetchMock.mockResolvedValueOnce(json(body));
    const res = await handleMiddleware(
      request('/reservations/abc', { theme: 'dark', apex_at: await sign(30), apex_rt: 'old-rt' }),
      deps(),
    );

    // Chamada à API: POST /auth/refresh com o refresh token no corpo e os headers do BFF.
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe('http://api.test/auth/refresh');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ refreshToken: 'old-rt' });
    const sent = new Headers(init?.headers);
    expect(sent.get('x-apex-bff-secret')).toBe(env.BFF_SHARED_SECRET);
    expect(sent.get('x-apex-client-ip')).toBe('203.0.113.7');
    expect(sent.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent.get('content-type')).toBe('application/json');
    expect(sent.get('authorization')).toBeNull();

    // O mesmo request chega à página com o token novo.
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(res.headers.get('x-middleware-override-headers')).toContain('cookie');
    expect(forwardedCookie(res)).toBe(`theme=dark; apex_at=${body.accessToken}; apex_rt=new-rt`);
    expect(res.headers.get('x-middleware-request-x-other')).toBe('keep');

    // E o navegador guarda os cookies novos, httpOnly, lax, path /.
    const at = res.cookies.get('apex_at');
    const rt = res.cookies.get('apex_rt');
    expect(at).toMatchObject({
      value: body.accessToken,
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 900,
    });
    expect(rt).toMatchObject({
      value: 'new-rt',
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 604800,
    });
  });

  it('renova também quando o cookie do access já sumiu', async () => {
    fetchMock.mockResolvedValueOnce(json(await tokensBody()));
    const res = await handleMiddleware(request('/reservations', { apex_rt: 'old-rt' }), deps());
    expect(res.cookies.get('apex_rt')?.value).toBe('new-rt');
    expect(forwardedCookie(res)).toContain('apex_rt=new-rt');
  });

  it('nunca loga os tokens', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    fetchMock.mockResolvedValueOnce(json(await tokensBody()));
    await handleMiddleware(request('/reservations', { apex_rt: 'old-rt' }), deps());
    fetchMock.mockResolvedValueOnce(apiError(401, 'INVALID_REFRESH_TOKEN'));
    await handleMiddleware(request('/reservations', { apex_rt: 'old-rt' }), deps());
    for (const spy of spies) {
      for (const call of spy.mock.calls) expect(JSON.stringify(call)).not.toMatch(/old-rt|new-rt/);
      spy.mockRestore();
    }
  });
});

describe('handleMiddleware: REFRESH_TOKEN_ROTATED (Foco 2, outra aba renovou primeiro)', () => {
  it('com access ainda válido, segue com ele e não apaga nada', async () => {
    fetchMock.mockResolvedValueOnce(apiError(401, 'REFRESH_TOKEN_ROTATED'));
    const at = await sign(30);
    const res = await handleMiddleware(
      request('/reservations', { apex_at: at, apex_rt: 'rt' }),
      deps(),
    );
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(setCookie(res)).not.toMatch(/apex_(at|rt)=/);
  });

  it('sem access válido, redireciona para a MESMA URL para usar os cookies do request concorrente', async () => {
    fetchMock.mockResolvedValueOnce(apiError(401, 'REFRESH_TOKEN_ROTATED'));
    const res = await handleMiddleware(
      request('/reservations?date=2026-12-17', { apex_rt: 'rt' }),
      deps(),
    );
    expect(res.status).toBe(307);
    expect(location(res)).toBe('http://web.test/reservations?date=2026-12-17');
    expect(setCookie(res)).not.toMatch(/apex_(at|rt)=/);
    // Marca de tentativa, curta, para não entrar em laço.
    expect(res.cookies.get('apex_rr')).toMatchObject({ value: '1', httpOnly: true, maxAge: 10 });
  });

  it('se já tentou uma vez, desiste para o login (sessão expirada) sem apagar os cookies', async () => {
    fetchMock.mockResolvedValueOnce(apiError(401, 'REFRESH_TOKEN_ROTATED'));
    const res = await handleMiddleware(
      request('/reservations', { apex_rt: 'rt', apex_rr: '1' }),
      deps(),
    );
    expect(location(res)).toBe('http://web.test/login?reason=expired&next=%2Freservations');
    expect(setCookie(res)).not.toMatch(/apex_(at|rt)=/);
    expect(res.cookies.get('apex_rr')).toMatchObject({ maxAge: 0 });
  });

  it('em POST (Server Action) não redireciona: segue e a action lida com o 401', async () => {
    fetchMock.mockResolvedValueOnce(apiError(401, 'REFRESH_TOKEN_ROTATED'));
    const res = await handleMiddleware(
      request('/reservations/new', { apex_rt: 'rt' }, { method: 'POST' }),
      deps(),
    );
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(setCookie(res)).not.toMatch(/apex_(at|rt)=/);
  });

  it('todo refresh bem-sucedido apaga a marca de tentativa, mesmo sem ela no request', async () => {
    fetchMock.mockResolvedValueOnce(json(await tokensBody()));
    const res = await handleMiddleware(request('/reservations', { apex_rt: 'rt' }), deps());
    expect(res.cookies.get('apex_rr')).toMatchObject({ value: '', maxAge: 0, path: '/' });
  });

  it('o refresh bem-sucedido depois limpa a marca de tentativa', async () => {
    fetchMock.mockResolvedValueOnce(json(await tokensBody()));
    const res = await handleMiddleware(
      request('/reservations', { apex_rt: 'rt', apex_rr: '1' }),
      deps(),
    );
    expect(res.cookies.get('apex_rr')).toMatchObject({ maxAge: 0 });
    expect(forwardedCookie(res)).not.toContain('apex_rr');
  });
});

describe('handleMiddleware: refresh recusado', () => {
  it.each([
    [401, 'INVALID_REFRESH_TOKEN'],
    [422, 'VALIDATION_ERROR'],
    [401, 'UNAUTHENTICATED'],
  ])('%i %s apaga os cookies e vai para /login?reason=expired&next=…', async (status, code) => {
    fetchMock.mockResolvedValueOnce(apiError(status, code));
    const res = await handleMiddleware(
      request('/reservations/abc?x=1', { apex_at: 'expired', apex_rt: 'rt' }),
      deps(),
    );
    expect(location(res)).toBe(
      'http://web.test/login?reason=expired&next=%2Freservations%2Fabc%3Fx%3D1',
    );
    expect(res.cookies.get('apex_at')).toMatchObject({ value: '', maxAge: 0, path: '/' });
    expect(res.cookies.get('apex_rt')).toMatchObject({ value: '', maxAge: 0, path: '/' });
  });

  it('refresh token maior que o limite do contrato nem vai à API', async () => {
    const res = await handleMiddleware(
      request('/reservations', { apex_rt: 'x'.repeat(257) }),
      deps(),
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(location(res)).toBe('http://web.test/login?reason=expired&next=%2Freservations');
    expect(res.cookies.get('apex_rt')).toMatchObject({ maxAge: 0 });
  });
});

describe('handleMiddleware: API fora do ar não desloga', () => {
  const failures: Array<[string, () => Promise<Response>]> = [
    ['erro de rede', () => Promise.reject(new TypeError('fetch failed'))],
    ['502 HTML', async () => new Response('<html>bad gateway</html>', { status: 502 })],
    ['500 INTERNAL_ERROR', async () => apiError(500, 'INTERNAL_ERROR')],
    ['429 RATE_LIMITED', async () => apiError(429, 'RATE_LIMITED')],
    ['200 com corpo inesperado', async () => json({ nope: true })],
  ];

  it.each(failures)('%s com access ainda válido: segue com o token atual', async (_name, fail) => {
    fetchMock.mockImplementationOnce(fail);
    const res = await handleMiddleware(
      request('/reservations', { apex_at: await sign(30), apex_rt: 'rt' }),
      deps(),
    );
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(setCookie(res)).not.toMatch(/apex_(at|rt)=/);
  });

  it.each(failures)(
    '%s sem access válido: página de erro de rede (503), cookies intactos',
    async (_name, fail) => {
      fetchMock.mockImplementationOnce(fail);
      const res = await handleMiddleware(request('/reservations', { apex_rt: 'rt' }), deps());
      expect(res.status).toBe(503);
      expect(res.headers.get('x-middleware-rewrite')).toBe('http://web.test/network-error');
      expect(setCookie(res)).not.toMatch(/apex_(at|rt)=/);
    },
  );

  it('a página de erro de rede recebe o que foi pedido (método e caminho, sem a query)', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    const res = await handleMiddleware(
      request('/reservations/abc?date=2026-12-17', { apex_rt: 'rt' }),
      deps(),
    );
    expect(res.headers.get('x-middleware-override-headers')).toContain('x-apex-requested');
    expect(res.headers.get('x-middleware-request-x-apex-requested')).toBe('GET /reservations/abc');
    // Os headers originais seguem na requisição repassada.
    expect(res.headers.get('x-middleware-request-x-other')).toBe('keep');
  });

  it('timeout da API conta como erro de rede', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) =>
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
        ),
    );
    const pending = handleMiddleware(request('/reservations', { apex_rt: 'rt' }), deps());
    await vi.advanceTimersByTimeAsync(5_000);
    const res = await pending;
    vi.useRealTimers();
    expect(res.status).toBe(503);
  });
});

describe('handleMiddleware: /login', () => {
  it('com sessão válida volta para o next', async () => {
    const res = await handleMiddleware(
      request('/login?next=%2Freservations%2Fnew%3FslotId%3Dabc', { apex_at: await sign(600) }),
      deps(),
    );
    expect(location(res)).toBe('http://web.test/reservations/new?slotId=abc');
  });

  it('com sessão válida e next com segmentos de ponto (/..//evil.com) fica no site', async () => {
    const res = await handleMiddleware(
      request('/login?next=%2F..%2F%2Fevil.com', { apex_at: await sign(600) }),
      deps(),
    );
    expect(location(res)).toBe('http://web.test/reservations');
  });

  it('sem sessão segue, mesmo com refresh, sem gastar rotação', async () => {
    const res = await handleMiddleware(request('/login', { apex_rt: 'rt' }), deps());
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('handleMiddleware: x-apex-requested só vem do próprio middleware', () => {
  const injected = { 'x-apex-requested': 'GET /texto-injetado' };
  const forwardedRequested = (res: Response) =>
    res.headers.get('x-middleware-request-x-apex-requested');
  const overridden = (res: Response) => res.headers.get('x-middleware-override-headers') ?? '';

  it('visita direta a /network-error: o header vindo de fora é removido', async () => {
    const res = await handleMiddleware(
      request('/network-error', {}, { headers: injected }),
      deps(),
    );
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(forwardedRequested(res)).toBeNull();
    expect(overridden(res)).not.toContain('x-apex-requested');
    expect(res.headers.get('x-middleware-request-x-other')).toBe('keep');
  });

  it('rota protegida com access válido: removido também', async () => {
    const res = await handleMiddleware(
      request('/reservations', { apex_at: await sign(600), apex_rt: 'rt' }, { headers: injected }),
      deps(),
    );
    expect(res.headers.get('x-middleware-next')).toBe('1');
    // Com override de headers: sem ele, o header de fora chegaria intacto à página.
    expect(res.headers.get('x-middleware-request-x-other')).toBe('keep');
    expect(forwardedRequested(res)).toBeNull();
    expect(overridden(res)).not.toContain('x-apex-requested');
  });

  it('refresh com sucesso: removido da requisição repassada', async () => {
    fetchMock.mockResolvedValueOnce(json(await tokensBody()));
    const res = await handleMiddleware(
      request('/reservations', { apex_rt: 'rt' }, { headers: injected }),
      deps(),
    );
    expect(forwardedRequested(res)).toBeNull();
  });

  it('no rewrite para /network-error, o valor é o do middleware, não o injetado', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    const res = await handleMiddleware(
      request('/reservations', { apex_rt: 'rt' }, { headers: injected }),
      deps(),
    );
    expect(forwardedRequested(res)).toBe('GET /reservations');
  });
});

describe.each([
  ['do admin', '/api/admin/slots'],
  ['do ticket do tempo real', '/api/realtime/ticket'],
])('handleMiddleware: rotas do BFF %s (respondem JSON)', (_name, path) => {
  const post = (cookies: Record<string, string>) => request(path, cookies, { method: 'POST' });

  it('access perto de expirar: renova e segue com os cookies novos (como a Server Action fazia)', async () => {
    fetchMock.mockResolvedValueOnce(json(await tokensBody()));
    const res = await handleMiddleware(post({ apex_at: await sign(30), apex_rt: 'rt' }), deps());
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(forwardedCookie(res)).toContain('apex_rt=new-rt');
  });

  it('sem sessão: segue sem redirecionar (a rota responde o login em JSON)', async () => {
    const res = await handleMiddleware(post({}), deps());
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(location(res)).toBeNull();
  });

  it('refresh recusado: apaga os cookies e segue, sem redirecionar', async () => {
    fetchMock.mockResolvedValueOnce(apiError(401, 'INVALID_REFRESH_TOKEN'));
    const res = await handleMiddleware(post({ apex_rt: 'rt' }), deps());
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(location(res)).toBeNull();
    expect(res.cookies.get('apex_rt')).toMatchObject({ maxAge: 0 });
  });

  it('outra aba renovou (ROTATED) com o access vencido: segue sem redirecionar nem apagar cookies', async () => {
    fetchMock.mockResolvedValueOnce(apiError(401, 'REFRESH_TOKEN_ROTATED'));
    const res = await handleMiddleware(post({ apex_at: await sign(-10), apex_rt: 'rt' }), deps());
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(location(res)).toBeNull();
    expect(res.cookies.get('apex_rt')).toBeUndefined();
  });

  it('API fora do ar sem access válido: segue (a rota responde o erro de rede), sem a página HTML', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    const res = await handleMiddleware(post({ apex_rt: 'rt' }), deps());
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(res.headers.get('x-middleware-rewrite')).toBeNull();
  });
});
