/** Destino padrão depois do login e quando o `next` recebido não é confiável. */
export const DEFAULT_AFTER_LOGIN = '/reservations';

const MAX_LENGTH = 2048;
/** Quantas camadas de percent-encoding desfazemos para checar (pega %252F%252F etc.). */
const MAX_DECODE_ROUNDS = 3;
const BASE = 'http://apex.invalid';

/**
 * Barra invertida (o navegador a trata como "/") ou caractere de controle (tab, CR, LF: o
 * navegador os remove do URL e "/\t/evil.com" vira "//evil.com"). O espaço é permitido: um
 * destino legítimo pode ter "?q=a%20b".
 */
function hasUnsafeChar(value: string): boolean {
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (char === '\\' || code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/** As formas do valor: ele mesmo e cada camada decodificada (null se a codificação for inválida). */
function decodedForms(value: string): string[] | null {
  const forms = [value];
  let current = value;
  for (let i = 0; i < MAX_DECODE_ROUNDS; i++) {
    let next: string;
    try {
      next = decodeURIComponent(current);
    } catch {
      return null;
    }
    if (next === current) break;
    forms.push(next);
    current = next;
  }
  return forms;
}

/**
 * Uma forma é segura se começa com "/" e não com "//", não tem barra invertida nem caractere de
 * controle e, DEPOIS da normalização do parser de URL (que resolve "/..//x" em "//x"), continua
 * na mesma origem e sem caminho começando por "//".
 */
function isSafeForm(form: string): boolean {
  if (!form.startsWith('/') || form.startsWith('//') || hasUnsafeChar(form)) return false;
  let url: URL;
  try {
    url = new URL(form, BASE);
  } catch {
    return false;
  }
  return url.origin === BASE && !url.pathname.startsWith('//');
}

/**
 * `next` do login sem redirecionamento aberto: só caminhos internos. Checa o valor recebido, cada
 * camada decodificada e o resultado final normalizado (o que vai para o Location), e por último
 * exige que o resultado resolva na própria origem. Recusa também valores longos e o próprio /login
 * (laço). Qualquer outra coisa vira /reservations. Edge-safe (usado pelo middleware).
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || next.length > MAX_LENGTH) return DEFAULT_AFTER_LOGIN;
  const inputForms = decodedForms(next);
  if (!inputForms || !inputForms.every(isSafeForm)) return DEFAULT_AFTER_LOGIN;

  const url = new URL(next, BASE);
  if (url.pathname === '/login' || url.pathname.startsWith('/login/')) return DEFAULT_AFTER_LOGIN;
  const result = `${url.pathname}${url.search}${url.hash}`;

  const resultForms = decodedForms(result);
  if (!resultForms || !resultForms.every(isSafeForm)) return DEFAULT_AFTER_LOGIN;
  // Última barreira: o que vai para o Location resolve na mesma origem.
  if (new URL(result, BASE).origin !== BASE) return DEFAULT_AFTER_LOGIN;
  return result;
}
