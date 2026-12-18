const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Colunas `@db.Uuid` recusam texto que não seja UUID (e, dentro de uma transação, abortam-na).
 * Os `findById` usam isto para tratar "id malformado" como "não encontrado".
 */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}
