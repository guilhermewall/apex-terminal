import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SEED_RESOURCES } from '../../prisma/seed-data/resources';

const SPACES = ['VIP_LOUNGE', 'GATE', 'HANGAR'];

describe('SEED_RESOURCES (fotos)', () => {
  it('tem os 9 espaços e os 4 serviços', () => {
    const spaces = SEED_RESOURCES.filter((r) => SPACES.includes(r.type));
    expect(spaces).toHaveLength(9);
    expect(SEED_RESOURCES).toHaveLength(13);
  });

  it('toda capa é /resources/<slug>/cover.webp', () => {
    for (const r of SEED_RESOURCES) expect(r.coverImage).toBe(`/resources/${r.slug}/cover.webp`);
  });

  it('cada espaço tem exatamente 2 fotos na galeria', () => {
    for (const r of SEED_RESOURCES.filter((x) => SPACES.includes(x.type))) {
      expect(r.gallery, r.slug).toEqual([
        `/resources/${r.slug}/1.webp`,
        `/resources/${r.slug}/2.webp`,
      ]);
    }
  });

  it('cada serviço tem só a capa (galeria vazia)', () => {
    for (const r of SEED_RESOURCES.filter((x) => !SPACES.includes(x.type))) {
      expect(r.gallery, r.slug).toEqual([]);
    }
  });

  it('os caminhos do seed coincidem com as 33 fotos aprovadas em scripts/photos/sources.json', () => {
    const sources = JSON.parse(
      readFileSync(join(__dirname, '../../../../scripts/photos/sources.json'), 'utf8'),
    ) as { dest: string }[];
    const approved = new Set(sources.map((s) => `/${s.dest}`));
    const seeded = new Set([
      '/terminal/patio.webp',
      '/terminal/saguao.webp',
      ...SEED_RESOURCES.flatMap((r) => [r.coverImage, ...r.gallery]),
    ]);
    expect(approved.size).toBe(33);
    expect([...seeded].sort()).toEqual([...approved].sort());
  });
});
