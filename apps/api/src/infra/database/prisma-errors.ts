/**
 * Detecção de violações de constraint do banco, por duck typing (não por `instanceof`):
 * o Prisma entrega o mesmo erro com classes e campos diferentes conforme o caminho
 * (query tipada, `$queryRaw`, dentro ou fora de `$transaction`), e assim os testes unitários
 * usam objetos sintéticos.
 */

const OVERLAP_CONSTRAINT = 'slot_no_overlap';
const OCCUPANT_INDEX = 'reservation_one_occupant_per_slot';
const LOCK_TIMEOUT_SQLSTATE = '55P03';

type ErrorLike = { code?: unknown; message?: unknown; meta?: unknown; cause?: unknown };

function asErrorLike(error: unknown): ErrorLike | null {
  return typeof error === 'object' && error !== null ? (error as ErrorLike) : null;
}

/** Textos onde o Prisma pode carregar o nome da constraint ou o SQLSTATE. */
function evidence(error: ErrorLike): string[] {
  const texts: string[] = [];
  if (typeof error.message === 'string') texts.push(error.message);
  if (typeof error.code === 'string') texts.push(error.code);
  const meta = error.meta;
  if (typeof meta === 'object' && meta !== null) texts.push(JSON.stringify(meta));
  return texts;
}

/**
 * R10: exclusion constraint `slot_no_overlap` (SQLSTATE 23P01). Não chega com um `code` do
 * Prisma (vem como PrismaClientUnknownRequestError, com o SQLSTATE e o nome da constraint
 * dentro da mensagem). Exigimos o NOME da constraint: um 23P01 de outra exclusion constraint,
 * hoje inexistente, não pode virar "slot sobreposto".
 */
export function isSlotOverlapViolation(error: unknown): boolean {
  const like = asErrorLike(error);
  if (!like) return false;
  const texts = evidence(like);
  const cause = asErrorLike(like.cause);
  if (cause) texts.push(...evidence(cause));
  return texts.some((t) => t.includes(OVERLAP_CONSTRAINT));
}

/**
 * R1: índice único parcial `reservation_one_occupant_per_slot`. O Prisma reporta P2002 com
 * `meta.target = ['slotId']` (as colunas do índice, não o nome dele). Qualquer outra unique
 * (ex.: `code`) tem outro target e não pode ser confundida com "slot já reservado".
 */
export function isOccupantViolation(error: unknown): boolean {
  const like = asErrorLike(error);
  if (!like || like.code !== 'P2002') return false;
  const meta = typeof like.meta === 'object' && like.meta !== null ? like.meta : null;
  const target = (meta as { target?: unknown } | null)?.target;
  const targets = Array.isArray(target) ? target : [target];
  return targets.some((t) => t === 'slotId' || t === OCCUPANT_INDEX);
}

/**
 * `SET LOCAL lock_timeout` estourou (SQLSTATE 55P03, lock_not_available) enquanto outra transação
 * segurava o lock da linha. Chega como erro bruto do Prisma com o SQLSTATE no `code`, no
 * `meta.code` ou na mensagem do Postgres (`code: "55P03"`). Só vale para erros cujo `name`
 * começa com `PrismaClient`: texto vindo do usuário (ex.: um caminho `/55P03` numa mensagem de
 * 404) jamais pode virar 409. Vira 409 CONCURRENT_OPERATION no filtro HTTP, e não 500.
 */
export function isLockTimeout(error: unknown): boolean {
  const like = asErrorLike(error) as (ErrorLike & { name?: unknown }) | null;
  if (!like || typeof like.name !== 'string' || !like.name.startsWith('PrismaClient')) return false;
  const meta = typeof like.meta === 'object' && like.meta !== null ? like.meta : null;
  if (like.code === LOCK_TIMEOUT_SQLSTATE) return true;
  if ((meta as { code?: unknown } | null)?.code === LOCK_TIMEOUT_SQLSTATE) return true;
  return (
    typeof like.message === 'string' && like.message.includes(`code: "${LOCK_TIMEOUT_SQLSTATE}"`)
  );
}
