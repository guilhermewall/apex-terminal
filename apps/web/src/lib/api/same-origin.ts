/**
 * A requisição veio de uma página deste site? As rotas do BFF que mutam (Ruling R14) precisam da
 * checagem que as Server Actions tinham embutida no Next: com os cookies httpOnly indo sozinhos,
 * outro site poderia disparar a mutação (CSRF).
 * - `Sec-Fetch-Site` (todo navegador atual manda): só `same-origin` passa;
 * - sem ele: `Origin` com o mesmo host da requisição (`x-forwarded-host` atrás do proxy);
 * - sem nenhum dos dois: recusa (um `fetch` de mutação no navegador sempre manda `Origin`).
 */
export function isSameOrigin(headers: Headers): boolean {
  const site = headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  const origin = headers.get('origin');
  const host = headers.get('x-forwarded-host') ?? headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
