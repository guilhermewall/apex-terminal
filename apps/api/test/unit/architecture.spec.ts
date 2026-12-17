import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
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

describe('arquitetura', () => {
  it('domínio e aplicação não importam Nest nem Prisma', () => {
    const files = domainFiles();
    expect(files.length).toBeGreaterThanOrEqual(5);
    expect(files.some((f) => f.endsWith(join('core', 'either.ts')))).toBe(true);

    const offenders = files.filter((f) => FORBIDDEN.test(readFileSync(f, 'utf8')));

    expect(offenders.map((f) => relative(SRC, f))).toEqual([]);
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
