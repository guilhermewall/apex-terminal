import type { Resource } from '../entities/resource';

/** Comparação por nome em pt-BR: "Ágora" vem antes de "Aurora" (acento não desloca a letra). */
export function compareNamesPtBr(a: string, b: string): number {
  return a.localeCompare(b, 'pt-BR');
}

/**
 * Ordem canônica de recursos: tipo e depois nome em pt-BR. Única fonte da regra: os leitores
 * Prisma e os em memória ordenam com esta função, então os dois se comportam igual.
 * (O Postgres não serve aqui: ORDER BY num enum segue a ordem de declaração, e a collation do
 * banco depende de como a imagem foi criada. Os conjuntos são pequenos, ordenar em memória é barato.)
 */
export function compareResources(a: Resource, b: Resource): number {
  return a.type.localeCompare(b.type) || compareNamesPtBr(a.name, b.name);
}
