import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { envShape } from '@/infra/env/env.schema';

const readme = readFileSync(join(__dirname, '../../../../README.md'), 'utf8');

/** Variáveis documentadas na tabela do README: a primeira coluna, entre crases. */
const documented = new Set(
  [...readme.matchAll(/^\|\s*`([A-Z][A-Z0-9_]+)`\s*\|/gm)].map((match) => match[1] ?? ''),
);

// Usadas pelas ferramentas (Prisma, docker compose, seed), fora do schema da API.
const TOOLING_VARIABLES = ['DIRECT_URL', 'APEX_DB_PORT', 'SEED_CONFIRM'];

// Só do web (README, "Variáveis de ambiente > Web"); o resto da tabela dele repete chaves da API.
const WEB_ONLY_VARIABLES = ['API_URL', 'API_PUBLIC_URL'];

describe('tabela de variáveis de ambiente do README', () => {
  it('documenta todas as chaves do schema de env da API', () => {
    const missing = Object.keys(envShape).filter((key) => !documented.has(key));

    expect(missing, `chaves do env.schema.ts sem linha no README: ${missing.join(', ')}`).toEqual(
      [],
    );
  });

  it('não documenta variáveis que não existem (nem no schema, nem nas ferramentas)', () => {
    const known = new Set([...Object.keys(envShape), ...TOOLING_VARIABLES, ...WEB_ONLY_VARIABLES]);
    const unknown = [...documented].filter((key) => !known.has(key));

    expect(unknown, `linhas do README sem chave real: ${unknown.join(', ')}`).toEqual([]);
  });

  it('documenta as variáveis de ferramenta e o .env.example só tem chaves conhecidas', () => {
    for (const key of TOOLING_VARIABLES) expect(documented.has(key), key).toBe(true);

    const example = readFileSync(join(__dirname, '../../.env.example'), 'utf8');
    const keys = [...example.matchAll(/^([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1] ?? '');
    const known = new Set([...Object.keys(envShape), 'DIRECT_URL']);
    expect(keys.filter((k) => !known.has(k))).toEqual([]);
  });
});
