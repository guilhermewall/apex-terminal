import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { envSchema, type Env } from './env.schema';
import { formatEnvError } from './format-env-error';

/**
 * Valida o ambiente. Em falha escreve a mensagem formatada no stderr e encerra
 * com código 1, antes de qualquer coisa do Nest subir (sem stack trace).
 * Não importa Nest de propósito.
 */
export function loadEnv(raw: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    process.stderr.write(`${formatEnvError(result.error, envSchema)}\n`);
    process.exit(1);
  }
  return result.data;
}

/** Carrega apps/api/.env se existir. Variáveis já definidas no processo têm prioridade. */
export function loadDotenvFile(path = resolve(__dirname, '../../../.env')): void {
  if (existsSync(path)) process.loadEnvFile(path);
}
