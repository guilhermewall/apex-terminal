import 'server-only';
import { isSameOrigin } from '@/lib/api/same-origin';
import type { AdminActionResult } from './mutations';

/**
 * O que as rotas do BFF das mutações do admin têm em comum (Ruling R14): confere a origem (CSRF),
 * lê o formulário, junta os ids do caminho (eles mandam sobre os do corpo) e responde o
 * `AdminActionResult` em JSON, sem cache. A mutação em si (sessão, token, API, erros e
 * revalidação) é a de `slot-mutations.ts`.
 */
const json = (body: AdminActionResult, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

const refused = (status: number, title: string) =>
  json({ ok: false, banner: { tone: 'error', title } }, status);

export const NOT_FOUND = () => refused(404, 'Esta ação não existe.');

export async function runAdminMutation(
  request: Request,
  mutation: (data: FormData) => Promise<AdminActionResult>,
  fromPath: Record<string, string> = {},
): Promise<Response> {
  if (!isSameOrigin(request.headers)) {
    return refused(403, 'Pedido recusado: ele não veio desta página.');
  }
  let data: FormData;
  try {
    data = await request.formData();
  } catch {
    return refused(400, 'Não entendemos o pedido. Atualize a página e tente de novo.');
  }
  for (const [name, value] of Object.entries(fromPath)) data.set(name, value);
  return json(await mutation(data));
}
