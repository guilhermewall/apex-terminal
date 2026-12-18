import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Auditoria estática: toda chamada a `apiFetch` escolhe o cache pelos helpers de `cache-policy`
 * (nada de opções inline) e nenhuma chamada com token usa `publicCache`. O guarda em tempo de
 * execução (token + cache compartilhado lança erro) está em server.spec.ts.
 */
const SRC = join(__dirname, '..', '..');
const SKIP = new Set(['lib/api/server.ts', 'lib/api/cache-policy.ts']);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.spec\.tsx?$/.test(name) ? [path] : [];
  });
}

/** Texto de cada `apiFetch(...)`, do parêntese de abertura ao que o fecha. */
function callsIn(text: string): string[] {
  const calls: string[] = [];
  for (const match of text.matchAll(/\bapiFetch(?:<[^>]*>)?\(/g)) {
    const start = match.index! + match[0].length;
    let depth = 1;
    let i = start;
    while (i < text.length && depth > 0) {
      if (text[i] === '(') depth++;
      else if (text[i] === ')') depth--;
      i++;
    }
    calls.push(text.slice(start, i - 1));
  }
  return calls;
}

const calls = sourceFiles(SRC)
  .filter((file) => !SKIP.has(relative(SRC, file)))
  .flatMap((file) => callsIn(readFileSync(file, 'utf8')).map((call) => ({ file, call })));

describe('auditoria de cache dos call sites de apiFetch', () => {
  it('encontra os call sites (a auditoria não está vazia)', () => {
    expect(calls.length).toBeGreaterThanOrEqual(10);
  });

  it.each(calls.map((c, i) => [`${relative(SRC, c.file)} #${i}`, c.call] as const))(
    '%s escolhe o cache por helper',
    (_name, call) => {
      expect(call).toMatch(/privateNoStore\(\)|publicCache\(|cacheFor\(/);
      expect(call).not.toMatch(/\bcache:|\bnext:/);
    },
  );

  it.each(
    calls
      .filter((c) => /accessToken/.test(c.call))
      .map((c) => [relative(SRC, c.file), c.call] as const),
  )('%s: chamada com token nunca usa publicCache', (_file, call) => {
    expect(call).not.toMatch(/publicCache\(|cacheFor\(/);
    expect(call).toMatch(/privateNoStore\(\)/);
  });
});
