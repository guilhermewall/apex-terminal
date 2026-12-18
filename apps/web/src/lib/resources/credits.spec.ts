import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import manifest from './photo-manifest.json';

/** CREDITS.md, na raiz do repositório, credita cada foto do manifesto (autor, link e licença). */
const credits = readFileSync(join(__dirname, '../../../../../CREDITS.md'), 'utf8');

describe('CREDITS.md', () => {
  it('explica a Licença Unsplash', () => {
    expect(credits).toContain('https://unsplash.com/license');
  });

  it.each(Object.entries(manifest))('credita %s', (path, entry) => {
    const line = credits.split('\n').find((l) => l.includes(`\`${path}\``));
    expect(line, `${path} não está no CREDITS.md`).toBeDefined();
    expect(line).toContain(entry.credit.author);
    expect(line).toContain(entry.credit.url);
    expect(line).toContain(entry.credit.license);
  });
});
