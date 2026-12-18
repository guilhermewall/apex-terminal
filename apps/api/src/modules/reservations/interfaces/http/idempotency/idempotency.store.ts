/** Quanto tempo uma resposta concluída vale (depois disso a chave é tratada como nova). */
export const IDEMPOTENCY_KEY_TTL_MS = 24 * 60 * 60 * 1000;
/** `in_progress` mais velha que isso é de um processo que caiu: pode ser reaproveitada. */
export const IDEMPOTENCY_STALE_IN_PROGRESS_MS = 60_000;

export type IdempotencyBegin =
  /** A chave é nossa: execute e depois chame `complete` (ou `release` se falhar). */
  | { state: 'new' }
  /** Já concluída com o mesmo corpo: devolva a resposta guardada. */
  | { state: 'replay'; status: number; body: unknown }
  /** A chave existe com outro corpo. */
  | { state: 'conflict' }
  /** Outra requisição com o mesmo corpo ainda está executando. */
  | { state: 'in_progress' };

/**
 * Porta da idempotência de `POST /reservations`. Chaves são por usuário (PK `(userId, key)`).
 * `begin` precisa ser atômico: dois `begin` paralelos com a mesma chave nunca recebem `new` juntos.
 */
export abstract class IdempotencyStore {
  abstract begin(userId: string, key: string, requestHash: string): Promise<IdempotencyBegin>;
  abstract complete(userId: string, key: string, status: number, body: unknown): Promise<void>;
  /** Apaga uma chave `in_progress` (falha 5xx ou inesperada) para o cliente poder tentar de novo. */
  abstract release(userId: string, key: string): Promise<void>;
}
