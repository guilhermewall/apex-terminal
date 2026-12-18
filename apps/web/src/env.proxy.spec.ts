import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const valid = {
  API_URL: 'http://localhost:3333',
  JWT_SECRET: 'a'.repeat(32),
  BFF_SHARED_SECRET: 'b'.repeat(32),
  REVALIDATE_SECRET: 'c'.repeat(16),
  WEB_URL: 'http://localhost:3000',
};

/** Importa um módulo `env` novo (o cache do Proxy é do módulo) com o process.env stubado. */
async function loadEnvModule(vars: Record<string, string | undefined>) {
  vi.resetModules();
  for (const key of [
    'API_URL',
    'API_PUBLIC_URL',
    'JWT_SECRET',
    'BFF_SHARED_SECRET',
    'REVALIDATE_SECRET',
    'WEB_URL',
    'NODE_ENV',
  ]) {
    vi.stubEnv(key, vars[key]);
  }
  return import('./env');
}

describe('env (Proxy lazy)', () => {
  beforeEach(() => vi.unstubAllEnvs());
  afterEach(() => vi.unstubAllEnvs());

  it('importar o módulo não lê nem valida o ambiente', async () => {
    await expect(loadEnvModule({})).resolves.toHaveProperty('env');
  });

  it('expõe as chaves tipadas por acesso de propriedade', async () => {
    const { env } = await loadEnvModule(valid);

    expect(env.API_URL).toBe('http://localhost:3333');
    expect(env.JWT_SECRET).toBe('a'.repeat(32));
    expect(env.NODE_ENV).toBe('development');
  });

  it('valida uma vez só e guarda em cache (mudar o process.env depois não muda o env)', async () => {
    const { env } = await loadEnvModule(valid);
    expect(env.WEB_URL).toBe('http://localhost:3000');

    vi.stubEnv('WEB_URL', 'https://outro.exemplo');

    expect(env.WEB_URL).toBe('http://localhost:3000');
  });

  it('suporta spread e Object.keys (ownKeys + descriptor)', async () => {
    const { env } = await loadEnvModule(valid);

    expect({ ...env }).toEqual({
      ...valid,
      NODE_ENV: 'development',
      API_PUBLIC_URL: valid.API_URL,
    });
    expect(Object.keys(env).sort()).toEqual(
      [
        'API_URL',
        'API_PUBLIC_URL',
        'BFF_SHARED_SECRET',
        'JWT_SECRET',
        'NODE_ENV',
        'REVALIDATE_SECRET',
        'WEB_URL',
      ].sort(),
    );
  });

  it('com ambiente inválido lança o erro formatado, listando todas as chaves', async () => {
    const { env } = await loadEnvModule({ ...valid, JWT_SECRET: 'curto', WEB_URL: undefined });

    expect(() => env.API_URL).toThrow(/Configuração inválida do web/);
    expect(() => env.API_URL).toThrow(/• JWT_SECRET: deve ter no mínimo 32 caracteres\./);
    expect(() => env.API_URL).toThrow(/• WEB_URL: obrigatória/);
  });

  it('não guarda o fracasso em cache: corrigido o ambiente, o próximo acesso funciona', async () => {
    const { env } = await loadEnvModule({ ...valid, JWT_SECRET: 'curto' });
    expect(() => env.API_URL).toThrow();

    vi.stubEnv('JWT_SECRET', 'c'.repeat(32));

    expect(env.JWT_SECRET).toBe('c'.repeat(32));
  });
});
