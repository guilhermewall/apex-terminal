import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

/** Contrato do scripts/setup-env.mjs (JS puro na raiz, fora do tsconfig da API). */
interface SetupEnv {
  renderEnvFromExample(
    example: string,
    generate?: (key: string) => string,
  ): { content: string; generated: string[] };
  mergeMissingKeys(
    example: string,
    existing: string,
    generate?: (key: string) => string,
  ): { content: string; added: string[] };
}

let setup: SetupEnv;

beforeAll(async () => {
  const url = pathToFileURL(join(__dirname, '../../../../scripts/setup-env.mjs')).href;
  setup = (await import(/* @vite-ignore */ url)) as SetupEnv;
});

const fakeGenerate = (key: string) => `gerado-${key}`;

const EXAMPLE = [
  '# Cabeçalho do arquivo.',
  '',
  '# Porta HTTP.',
  'PORT=3333',
  '# Segredo do JWT.',
  'JWT_SECRET=__GENERATE__',
  '# Segredo do BFF.',
  'BFF_SHARED_SECRET=__GENERATE__',
  '# Limites de auth.',
  'AUTH_RATE_LIMIT=10',
  'AUTH_RATE_TTL_SECONDS=60',
  '',
].join('\n');

describe('setup-env', () => {
  it('cria o .env novo trocando __GENERATE__ e listando as chaves geradas', () => {
    const { content, generated } = setup.renderEnvFromExample(EXAMPLE, fakeGenerate);

    expect(content).toContain('JWT_SECRET=gerado-JWT_SECRET');
    expect(content).toContain('BFF_SHARED_SECRET=gerado-BFF_SHARED_SECRET');
    expect(content).toContain('PORT=3333');
    expect(content).not.toContain('__GENERATE__');
    expect(generated).toEqual(['JWT_SECRET', 'BFF_SHARED_SECRET']);
  });

  it('acrescenta só as chaves que faltam, sem tocar nos valores existentes', () => {
    const existing = ['PORT=4000', 'JWT_SECRET=segredo-antigo', ''].join('\n');

    const { content, added } = setup.mergeMissingKeys(EXAMPLE, existing, fakeGenerate);

    expect(added).toEqual(['BFF_SHARED_SECRET', 'AUTH_RATE_LIMIT', 'AUTH_RATE_TTL_SECONDS']);
    expect(content.startsWith(existing)).toBe(true);
    expect(content).toContain('PORT=4000');
    expect(content).toContain('JWT_SECRET=segredo-antigo');
    expect(content).toContain('BFF_SHARED_SECRET=gerado-BFF_SHARED_SECRET');
    expect(content).toContain('# Segredo do BFF.');
    expect(content).toContain('AUTH_RATE_TTL_SECONDS=60');
    expect(content).not.toContain('__GENERATE__');
  });

  it('não mexe em nada quando o .env já tem todas as chaves (idempotente)', () => {
    const complete = setup.renderEnvFromExample(EXAMPLE, fakeGenerate).content;

    const { content, added } = setup.mergeMissingKeys(EXAMPLE, complete, fakeGenerate);

    expect(added).toEqual([]);
    expect(content).toBe(complete);
  });

  it('trata chave presente mas vazia como existente (valor do usuário)', () => {
    const { content, added } = setup.mergeMissingKeys(
      EXAMPLE,
      'PORT=\nJWT_SECRET=x\n',
      fakeGenerate,
    );

    expect(added).not.toContain('PORT');
    expect(content).toContain('PORT=\n');
  });

  it('acrescenta uma quebra de linha quando o .env não termina com uma', () => {
    const { content } = setup.mergeMissingKeys(EXAMPLE, 'PORT=4000', fakeGenerate);

    expect(content.startsWith('PORT=4000\n')).toBe(true);
  });
});
