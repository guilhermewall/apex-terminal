const REQUIRED = ['DATABASE_URL', 'DIRECT_URL'] as const;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Trava de segurança do e2e: o `prisma migrate deploy` conecta pela DIRECT_URL, então as DUAS
 * URLs precisam estar no `.env.test` e apontar para o `apex_test` em host local.
 */
export function assertTestDatabaseUrls(env: Record<string, string | undefined>): void {
  for (const key of REQUIRED) {
    const value = env[key];
    if (!value)
      throw new Error(`${key} ausente no .env.test (o e2e exige DATABASE_URL e DIRECT_URL).`);
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error(`${key} do .env.test não é uma URL válida.`);
    }
    if (url.pathname !== '/apex_test') {
      throw new Error(`${key} deve apontar para o banco apex_test (veio ${url.pathname}).`);
    }
    if (!LOCAL_HOSTS.has(url.hostname)) {
      throw new Error(`${key} deve apontar para um host local (veio ${url.hostname}).`);
    }
  }
}
