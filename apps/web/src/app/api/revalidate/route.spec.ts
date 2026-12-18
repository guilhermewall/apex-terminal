import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Webhook de revalidação do cache público: quem chama é a API (http-web-cache-revalidator), e o
 * segredo no header é a autenticação. Sem checagem de mesma origem e sem cookies.
 */
const SECRET = 'segredo-de-teste-0123456789';
const { revalidateTag } = vi.hoisted(() => ({ revalidateTag: vi.fn() }));
vi.mock('next/cache', () => ({ revalidateTag: (tag: string) => revalidateTag(tag) }));
vi.mock('@/env', () => ({ env: { REVALIDATE_SECRET: 'segredo-de-teste-0123456789' } }));

import { POST } from './route';
import { config } from '@/middleware';

function call(
  body: unknown,
  headers: Record<string, string> = { 'x-apex-revalidate-secret': SECRET },
) {
  return POST(
    new Request('http://web.test/api/revalidate', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

beforeEach(() => revalidateTag.mockReset());

describe('POST /api/revalidate', () => {
  it('com o segredo certo revalida cada tag e responde 200 sem cache', async () => {
    const res = await call({ tags: ['slots', 'resources'] });

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ ok: true, revalidated: ['slots', 'resources'] });
    expect(revalidateTag.mock.calls).toEqual([['slots'], ['resources']]);
  });

  it('aceita só "slots" (o que a API manda na prática)', async () => {
    const res = await call({ tags: ['slots'] });

    expect(await res.json()).toEqual({ ok: true, revalidated: ['slots'] });
    expect(revalidateTag).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['sem o header', {}],
    ['com segredo errado', { 'x-apex-revalidate-secret': 'errado' }],
    ['com segredo de outro tamanho', { 'x-apex-revalidate-secret': SECRET + 'x' }],
    ['com header vazio', { 'x-apex-revalidate-secret': '' }],
  ])('401 { ok: false } %s, sem revalidar nada', async (_name, headers) => {
    const res = await call({ tags: ['slots'] }, headers);

    expect(res.status).toBe(401);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ ok: false });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('checa o segredo antes de olhar o corpo (corpo inválido sem segredo é 401)', async () => {
    const res = await call('nao-e-json', {});

    expect(res.status).toBe(401);
  });

  it.each([
    ['tag fora da lista fechada', { tags: ['reservations'] }],
    ['uma tag boa e uma ruim', { tags: ['slots', 'users'] }],
    ['lista vazia', { tags: [] }],
    ['mais de duas tags', { tags: ['slots', 'resources', 'slots'] }],
    ['sem o campo tags', {}],
    ['tags que não é lista', { tags: 'slots' }],
    ['corpo que não é JSON', 'nao-e-json'],
  ])('400 com %s, sem revalidar nada', async (_name, body) => {
    const res = await call(body);

    expect(res.status).toBe(400);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect((await res.json()).ok).toBe(false);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('o matcher do middleware não cobre /api/revalidate (a API não tem sessão)', () => {
    const patterns = config.matcher.map((m) => new RegExp(`^${m.replace(/:path\*/g, '.*')}$`));

    expect(patterns.some((p) => p.test('/api/revalidate'))).toBe(false);
    // Sanidade do teste: o matcher cobre as rotas irmãs do BFF.
    expect(patterns.some((p) => p.test('/api/admin/slots'))).toBe(true);
  });
});
