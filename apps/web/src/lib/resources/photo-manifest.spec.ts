import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SEED_RESOURCES } from '../../../../api/prisma/seed-data/resources';
import { existsInPublic } from './photo';
import manifest from './photo-manifest.json';

/**
 * Manifesto, arquivos em public/ e seed andam juntos (Review Focus 2): uma foto sem entrada no
 * manifesto perde o blur e a legenda; uma entrada sem arquivo, ou um caminho do seed sem arquivo,
 * vira placeholder na tela. Cada falha cita o arquivo.
 */
const publicDir = join(__dirname, '../../../public');

function webpFiles(dir: string): string[] {
  return readdirSync(join(publicDir, dir), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.webp'))
    .map(
      (file) =>
        `/${relative(publicDir, join(publicDir, dir, file))
          .split(sep)
          .join('/')}`,
    );
}

const files = [...webpFiles('resources'), ...webpFiles('terminal')].sort();
const keys = Object.keys(manifest).sort();

describe('fotos: manifesto, public/ e seed', () => {
  it('há fotos em public/ (33: 9 espaços × 3, 4 serviços, 2 da casa)', () => {
    expect(files).toHaveLength(33);
  });

  it('todo .webp de public/resources e public/terminal tem entrada no manifesto', () => {
    const missing = files.filter((file) => !keys.includes(file));
    expect(missing, `sem entrada no manifesto: ${missing.join(', ')}`).toEqual([]);
  });

  it('toda entrada do manifesto tem arquivo em public/', () => {
    const orphans = keys.filter((key) => !existsInPublic(publicDir, key));
    expect(orphans, `entrada sem arquivo: ${orphans.join(', ')}`).toEqual([]);
  });

  it('todo caminho do seed (capas e galerias) tem arquivo em public/', () => {
    const paths = SEED_RESOURCES.flatMap((r) => [r.coverImage, ...r.gallery]);
    expect(paths).toHaveLength(31);
    const missing = paths.filter((path) => !existsInPublic(publicDir, path));
    expect(missing, `caminho do seed sem arquivo: ${missing.join(', ')}`).toEqual([]);
  });

  it('toda entrada tem medidas, blur WebP, alt e crédito Unsplash', () => {
    for (const [key, entry] of Object.entries(manifest)) {
      expect(entry.width, key).toBeGreaterThan(0);
      expect(entry.height, key).toBeGreaterThan(0);
      expect(entry.blurDataURL, key).toMatch(/^data:image\/webp;base64,/);
      expect(entry.alt.trim(), key).not.toBe('');
      expect(entry.credit.url, key).toMatch(/^https:\/\/unsplash\.com\/photos\//);
      expect(entry.credit.license, key).toBe('Unsplash License');
    }
  });
});
