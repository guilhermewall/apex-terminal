import { vi } from 'vitest';
import type { AdminActionResult } from '@/lib/admin/mutations';

export type RouteSpy = (data: FormData) => Promise<AdminActionResult>;

/**
 * `fetch` de mentira para as rotas do BFF do painel do admin (Ruling R14): cada chave é
 * `"MÉTODO /caminho"`; o espião recebe o formulário enviado e devolve o `AdminActionResult`, que
 * volta como JSON. Rota que não está na lista falha o teste.
 */
export function stubRouteFetch(routes: Record<string, RouteSpy>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const route = routes[`${init?.method ?? 'GET'} ${url}`];
      if (!route) throw new Error(`rota inesperada: ${init?.method} ${url}`);
      return Response.json(await route(init?.body as FormData));
    }),
  );
}
