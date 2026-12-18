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

/** Resolve um specifier para caminho absoluto dentro de `src` (alias `@/` ou relativo). */
function resolveSpecifier(file: string, specifier: string): string | null {
  if (specifier.startsWith('@/')) return join(SRC, specifier.slice(2));
  if (specifier.startsWith('.')) return resolve(dirname(file), specifier);
  return null;
}

/**
 * Arquivos de `from` que importam algo de `to` (qualquer camada). A direção natural é
 * reservations → slots (uma reserva é feita num slot); o inverso acopla os módulos em ciclo.
 */
function crossModuleOffenders(from: string, to: string): string[] {
  const target = join(MODULES, to) + sep;
  return listTs(join(MODULES, from))
    .filter((file) =>
      [...readFileSync(file, 'utf8').matchAll(IMPORT_SPECIFIER)].some((m) => {
        const resolved = resolveSpecifier(file, m[1]!);
        return resolved !== null && (resolved + sep).startsWith(target);
      }),
    )
    .map((f) => relative(SRC, f));
}

describe('arquitetura', () => {
  it('domínio e aplicação não importam Nest nem Prisma', () => {
    const files = domainFiles();
    expect(files.length).toBeGreaterThanOrEqual(5);
    expect(files.some((f) => f.endsWith(join('core', 'either.ts')))).toBe(true);

    const offenders = files.filter((f) => FORBIDDEN.test(readFileSync(f, 'utf8')));

    expect(offenders.map((f) => relative(SRC, f))).toEqual([]);
  });

  it('slots não depende de reservations (a dependência é reservations → slots)', () => {
    expect(listTs(join(MODULES, 'slots')).length).toBeGreaterThanOrEqual(5);
    expect(crossModuleOffenders('slots', 'reservations')).toEqual([]);
  });

  it('o detector de dependência entre módulos resolve alias e caminhos relativos', () => {
    const file = join(MODULES, 'slots', 'domain', 'slot', 'enterprise', 'services', 'x.ts');
    expect(resolveSpecifier(file, '@/modules/reservations/a')).toBe(
      join(MODULES, 'reservations', 'a'),
    );
    expect(resolveSpecifier(file, '../../../../../reservations/a')).toBe(
      join(MODULES, 'reservations', 'a'),
    );
    expect(resolveSpecifier(file, '@apex/contracts')).toBeNull();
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
