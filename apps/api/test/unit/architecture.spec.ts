import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..', '..', 'src');
const FORBIDDEN =
  /(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)['"](?:@nestjs|@prisma|prisma)(?:[/'"])/;

function listTs(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .map((f) => join(dir, f))
    .filter((f) => f.endsWith('.ts') && statSync(f).isFile());
}

function domainFiles(): string[] {
  const files = listTs(join(SRC, 'core'));
  const modules = join(SRC, 'modules');
  if (existsSync(modules)) {
    for (const m of readdirSync(modules, { withFileTypes: true })) {
      if (m.isDirectory()) files.push(...listTs(join(modules, m.name, 'domain')));
    }
  }
  return files;
}

const MODULES = join(SRC, 'modules');
const IMPORT_SPECIFIER = /(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)['"]([^'"]+)['"]/g;

/**
 * Resolve um specifier para caminho absoluto dentro de `src`: alias `@/`, `src/...` (o
 * `baseUrl: "."` do tsconfig aceita) ou relativo. Pacotes devolvem `null`.
 */
function resolveSpecifier(file: string, specifier: string): string | null {
  if (specifier.startsWith('@/')) return join(SRC, specifier.slice(2));
  if (specifier.startsWith('src/')) return join(SRC, specifier.slice('src/'.length));
  if (specifier.startsWith('.')) return resolve(dirname(file), specifier);
  return null;
}

/**
 * Dependências permitidas entre módulos (além do próprio). A direção natural é
 * reservations → slots (uma reserva é feita num slot) e reservations → notifications (e-mails);
 * o inverso acoplaria os módulos em ciclo. Módulo novo precisa entrar aqui de propósito.
 */
const ALLOWED_MODULE_DEPENDENCIES: Record<string, readonly string[]> = {
  reservations: ['slots', 'notifications'],
  slots: [],
  identity: [],
  notifications: [],
  health: [],
  // O stream SSE troca o ticket de tempo real, que é emitido pela identidade.
  realtime: ['identity'],
};

/** Módulo de `src/modules/<nome>/...` a que um caminho absoluto pertence, ou `null`. */
function moduleOf(path: string): string | null {
  const rel = relative(MODULES, path);
  if (rel.startsWith('..') || rel === '') return null;
  return rel.split(sep)[0] ?? null;
}

/** Importações que cruzam módulos fora da lista permitida, como "arquivo → módulo". */
function moduleDependencyViolations(): string[] {
  const violations: string[] = [];
  for (const m of readdirSync(MODULES, { withFileTypes: true })) {
    if (!m.isDirectory()) continue;
    const allowed = ALLOWED_MODULE_DEPENDENCIES[m.name];
    if (!allowed) {
      violations.push(`${m.name}: módulo fora de ALLOWED_MODULE_DEPENDENCIES`);
      continue;
    }
    for (const file of listTs(join(MODULES, m.name))) {
      for (const match of readFileSync(file, 'utf8').matchAll(IMPORT_SPECIFIER)) {
        const resolved = resolveSpecifier(file, match[1]!);
        const target = resolved === null ? null : moduleOf(resolved);
        if (target && target !== m.name && !allowed.includes(target)) {
          violations.push(`${relative(SRC, file)} → ${target}`);
        }
      }
    }
  }
  return violations;
}

describe('arquitetura', () => {
  it('domínio e aplicação não importam Nest nem Prisma', () => {
    const files = domainFiles();
    expect(files.length).toBeGreaterThanOrEqual(5);
    expect(files.some((f) => f.endsWith(join('core', 'either.ts')))).toBe(true);

    const offenders = files.filter((f) => FORBIDDEN.test(readFileSync(f, 'utf8')));

    expect(offenders.map((f) => relative(SRC, f))).toEqual([]);
  });

  it('módulos só dependem dos permitidos (reservations → slots, notifications; os demais de nenhum)', () => {
    expect(listTs(join(MODULES, 'slots')).length).toBeGreaterThanOrEqual(5);
    expect(moduleDependencyViolations()).toEqual([]);
  });

  it('o detector de dependência entre módulos resolve alias, `src/` e caminhos relativos', () => {
    const file = join(MODULES, 'slots', 'domain', 'slot', 'enterprise', 'services', 'x.ts');
    expect(resolveSpecifier(file, '@/modules/reservations/a')).toBe(
      join(MODULES, 'reservations', 'a'),
    );
    expect(resolveSpecifier(file, '../../../../../reservations/a')).toBe(
      join(MODULES, 'reservations', 'a'),
    );
    // `baseUrl: "."` no tsconfig faz `src/...` compilar também.
    expect(resolveSpecifier(file, 'src/modules/reservations/a')).toBe(
      join(MODULES, 'reservations', 'a'),
    );
    expect(resolveSpecifier(file, '@apex/contracts')).toBeNull();
    expect(moduleOf(join(MODULES, 'reservations', 'a.ts'))).toBe('reservations');
    expect(moduleOf(join(SRC, 'core', 'either.ts'))).toBeNull();
  });

  it('o detector reconhece imports proibidos', () => {
    expect(FORBIDDEN.test(`import { X } from '@nestjs/common';`)).toBe(true);
    expect(FORBIDDEN.test(`import { P } from "@prisma/client";`)).toBe(true);
    expect(FORBIDDEN.test(`import 'prisma';`)).toBe(true);
    expect(FORBIDDEN.test(`const x = await import('@nestjs/core');`)).toBe(true);
    expect(FORBIDDEN.test(`import { z } from 'zod';`)).toBe(false);
    expect(FORBIDDEN.test(`import { a } from './prisma-like';`)).toBe(false);
  });
});
