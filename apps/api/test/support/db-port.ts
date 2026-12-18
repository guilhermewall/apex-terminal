import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

export const DEFAULT_DB_PORT = 5433;

/** Valor de `key` num texto no formato .env (ignora comentários e aspas), ou `undefined`. */
export function parseDotenvValue(text: string, key: string): string | undefined {
  const value = parseEnv(text)[key];
  return value === '' ? undefined : value;
}

/**
 * Porta do Postgres do host: `APEX_DB_PORT` do processo, depois a do `.env` da raiz (o mesmo que
 * o docker compose lê), depois 5433. É o que faz uma única configuração valer para
 * `db:up`, migrate, seed e e2e.
 */
export function resolveDbPort(
  processEnv: Record<string, string | undefined>,
  rootEnvText: string | undefined,
): number {
  const raw =
    (processEnv.APEX_DB_PORT || undefined) ??
    (rootEnvText ? parseDotenvValue(rootEnvText, 'APEX_DB_PORT') : undefined);
  if (raw === undefined) return DEFAULT_DB_PORT;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`APEX_DB_PORT inválida ("${raw}"): informe um número entre 1 e 65535.`);
  }
  return port;
}

/** Cópia do env com a porta de DATABASE_URL e DIRECT_URL trocada (o resto da URL fica igual). */
export function withDbPort(env: Record<string, string>, port: number): Record<string, string> {
  const out = { ...env };
  for (const key of ['DATABASE_URL', 'DIRECT_URL']) {
    const value = out[key];
    if (!value)
      throw new Error(`${key} ausente no .env.test (o e2e exige DATABASE_URL e DIRECT_URL).`);
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error(`${key} do .env.test não é uma URL válida.`);
    }
    url.port = String(port);
    out[key] = url.toString();
  }
  return out;
}

/** `.env.test` com a porta do banco resolvida (APEX_DB_PORT do processo ou do .env da raiz). */
export function loadTestEnv(apiRoot: string): Record<string, string> {
  const rootEnvPath = join(apiRoot, '..', '..', '.env');
  const rootEnv = existsSync(rootEnvPath) ? readFileSync(rootEnvPath, 'utf8') : undefined;
  const base = parseEnv(readFileSync(join(apiRoot, '.env.test'), 'utf8')) as Record<string, string>;
  return withDbPort(base, resolveDbPort(process.env, rootEnv));
}
