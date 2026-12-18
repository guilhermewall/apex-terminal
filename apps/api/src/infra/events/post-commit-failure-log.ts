/**
 * Log de falha em handler pós-commit. O pino só serializa `Error` na chave `err` e, de todo modo,
 * a mensagem de um erro de integração (e-mail, SMTP) pode carregar dados pessoais, como o
 * destinatário. Por isso vai no topo do objeto só um formato saneado: nome e código do erro,
 * nunca `message` nem stack.
 */
export interface PostCommitFailureLogger {
  error(obj: Record<string, unknown>, message: string): void;
}

interface FailureMeta {
  event?: unknown;
  handler?: unknown;
  aggregateId?: unknown;
  error?: unknown;
}

function pick(value: unknown, key: 'name' | 'code'): string | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const found = (value as Record<string, unknown>)[key];
  return typeof found === 'string' ? found : undefined;
}

export function logPostCommitFailure(
  logger: PostCommitFailureLogger,
  message: string,
  meta?: unknown,
): void {
  const { event, handler, aggregateId, error } = (meta ?? {}) as FailureMeta;
  logger.error(
    {
      event,
      handler,
      aggregateId,
      errName: pick(error, 'name'),
      errCode: pick(error, 'code'),
    },
    message,
  );
}
