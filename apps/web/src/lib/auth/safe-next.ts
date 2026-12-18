/** Destino padrão depois do login e quando o `next` recebido não é confiável. */
export const DEFAULT_AFTER_LOGIN = '/reservations';

const MAX_LENGTH = 2048;
const BASE = 'http://apex.invalid';

/** Barra invertida (o navegador a trata como "/") ou caractere de controle/espaço. */
function hasUnsafeChar(value: string): boolean {
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (char === '\\' || code <= 0x20 || code === 0x7f) return true;
  }
  return false;
}

function decodeSafely(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/**
 * `next` do login sem redirecionamento aberto: só caminhos internos que comecem com "/" e não com
 * "//". Recusa também barras invertidas e caracteres de controle (o navegador os normaliza para
 * "//evil.com"), as mesmas formas codificadas (%5C, %2F%2F, %09), valores longos e o próprio
 * /login (laço). Qualquer outra coisa vira /reservations. Edge-safe (usado pelo middleware).
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || next.length > MAX_LENGTH) return DEFAULT_AFTER_LOGIN;
  const decoded = decodeSafely(next);
  if (decoded === null) return DEFAULT_AFTER_LOGIN;

  for (const candidate of [next, decoded]) {
    if (!candidate.startsWith('/') || candidate.startsWith('//')) return DEFAULT_AFTER_LOGIN;
    if (hasUnsafeChar(candidate)) return DEFAULT_AFTER_LOGIN;
  }

  let url: URL;
  try {
    url = new URL(next, BASE);
  } catch {
    return DEFAULT_AFTER_LOGIN;
  }
  if (url.origin !== BASE) return DEFAULT_AFTER_LOGIN;
  if (url.pathname === '/login' || url.pathname.startsWith('/login/')) return DEFAULT_AFTER_LOGIN;
  return `${url.pathname}${url.search}${url.hash}`;
}
