import { ACCESS_COOKIE, REFRESH_COOKIE, cookieOptions } from './tokens';

// Edge-safe: usado pelo middleware e pelas Server Actions.

/**
 * Validade dos cookies, igual aos padrões da API (ACCESS_TOKEN_TTL_SECONDS=900,
 * REFRESH_TOKEN_TTL_DAYS=7). Se a API mudar o TTL do access, o cookie só some antes ou depois do
 * token: o middleware renova quando ele falta e o `verifyAccessToken` recusa o expirado.
 */
export const ACCESS_COOKIE_MAX_AGE = 15 * 60;
export const REFRESH_COOKIE_MAX_AGE = 7 * 24 * 60 * 60;

/**
 * Marca curta do middleware: "já tentei reler os cookies depois de um REFRESH_TOKEN_ROTATED".
 * Todo login e todo refresh bem-sucedido a apagam, para que uma marca velha não mande um ROTATED
 * sem relação direto para o login.
 */
export const ROTATION_RETRY_COOKIE = 'apex_rr';

export type SessionCookie = {
  name: string;
  value: string;
  options: ReturnType<typeof cookieOptions>;
};

export function sessionCookies(tokens: {
  accessToken: string;
  refreshToken: string;
}): SessionCookie[] {
  return [
    {
      name: ACCESS_COOKIE,
      value: tokens.accessToken,
      options: cookieOptions(ACCESS_COOKIE_MAX_AGE),
    },
    {
      name: REFRESH_COOKIE,
      value: tokens.refreshToken,
      options: cookieOptions(REFRESH_COOKIE_MAX_AGE),
    },
  ];
}

/** Cookie que apaga a marca de tentativa de rotação. */
export function clearedRotationRetryCookie(): SessionCookie {
  return { name: ROTATION_RETRY_COOKIE, value: '', options: cookieOptions(0) };
}

/** Apaga os dois cookies (mesmo path e flags, maxAge 0). */
export function clearedSessionCookies(): SessionCookie[] {
  return [ACCESS_COOKIE, REFRESH_COOKIE].map((name) => ({
    name,
    value: '',
    options: cookieOptions(0),
  }));
}

/**
 * Reescreve o header `cookie` da requisição repassada: troca ou acrescenta os valores dados e
 * remove os marcados com `null`, preservando os demais cookies. É o que faz o Server Component do
 * MESMO request ler o access token novo depois de um refresh no middleware.
 */
export function rewriteCookieHeader(
  header: string | null,
  updates: Record<string, string | null>,
): string {
  const pending = new Map(Object.entries(updates));
  const parts: string[] = [];
  for (const raw of (header ?? '').split(';')) {
    const pair = raw.trim();
    if (!pair) continue;
    const name = pair.slice(0, pair.indexOf('=') === -1 ? pair.length : pair.indexOf('=')).trim();
    if (!pending.has(name)) {
      parts.push(pair);
      continue;
    }
    const value = pending.get(name);
    pending.delete(name);
    if (value !== null && value !== undefined) parts.push(`${name}=${value}`);
  }
  for (const [name, value] of pending) if (value !== null) parts.push(`${name}=${value}`);
  return parts.join('; ');
}
