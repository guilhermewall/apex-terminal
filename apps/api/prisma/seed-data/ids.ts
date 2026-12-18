import { createHash } from 'node:crypto';

/**
 * UUID no formato v4 derivado de um nome: o mesmo nome dá sempre o mesmo id. É o que deixa o
 * seed reproduzível (rodar de novo recria as mesmas linhas, com os mesmos ids) e ainda aceito
 * pelos repositórios, que recusam id malformado.
 */
export function deterministicUuid(name: string): string {
  const hex = createHash('sha1').update(`apex-terminal:${name}`).digest('hex').slice(0, 32);
  const variant = ((parseInt(hex[16] ?? '0', 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
