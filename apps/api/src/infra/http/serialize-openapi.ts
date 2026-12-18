import { sortKeysDeep } from './sort-keys';

/**
 * Forma canônica do openapi.json: chaves ordenadas, 2 espaços e quebra de linha final. Estável
 * entre execuções, então um `git diff` só mostra mudança real de contrato.
 */
export function serializeOpenApi(document: object): string {
  return `${JSON.stringify(sortKeysDeep(document), null, 2)}\n`;
}
