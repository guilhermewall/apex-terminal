import { createHash, timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { env } from '@/env';

/**
 * Webhook que a API chama quando um slot ou recurso muda (infra/events/http-web-cache-revalidator):
 * invalida as tags do cache público (`publicCache(['slots', 'resources'])`). Quem chama é a API,
 * não um navegador: o segredo no header é a autenticação, então não há checagem de mesma origem.
 * Fora do matcher do middleware (não há sessão aqui).
 */
const SECRET_HEADER = 'x-apex-revalidate-secret';

// Lista fechada: qualquer outra tag é recusada, para o webhook não virar um "limpa tudo".
const bodySchema = z.object({
  tags: z
    .array(z.enum(['slots', 'resources']))
    .min(1)
    .max(2),
});

const json = (body: object, status: number) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** Compara o SHA-256 dos dois valores: tempo constante e sem vazar o tamanho do segredo. */
function secretMatches(received: string | null, expected: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(received ?? ''), digest(expected));
}

export async function POST(request: Request): Promise<Response> {
  if (!secretMatches(request.headers.get(SECRET_HEADER), env.REVALIDATE_SECRET)) {
    return json({ ok: false }, 401);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false }, 400);
  }
  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) return json({ ok: false }, 400);

  for (const tag of parsed.data.tags) revalidateTag(tag);
  return json({ ok: true, revalidated: parsed.data.tags }, 200);
}
