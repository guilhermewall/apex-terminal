import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolveResourcePhoto } from './photo';

const base = {
  name: 'Gate E2',
  type: 'GATE' as const,
  coverImage: '/resources/gate-e2/cover.webp',
};

describe('resolveResourcePhoto (server)', () => {
  let publicDir: string;

  beforeAll(() => {
    publicDir = mkdtempSync(join(tmpdir(), 'apex-public-'));
    mkdirSync(join(publicDir, 'resources/gate-e2'), { recursive: true });
    writeFileSync(join(publicDir, 'resources/gate-e2/cover.webp'), 'x');
  });
  afterAll(() => rmSync(publicDir, { recursive: true, force: true }));

  it('arquivo existe em public/: devolve o src', () => {
    expect(resolveResourcePhoto(base, 'strip', { publicDir })).toEqual({
      src: '/resources/gate-e2/cover.webp',
      alt: 'Foto de Gate E2',
      caption: 'Gate E2',
    });
  });

  it('arquivo ainda não existe (fotos chegam no Plano 5): src null e a legenda do placeholder', () => {
    const photo = resolveResourcePhoto(
      { ...base, name: 'Hangar 3', type: 'HANGAR', coverImage: '/resources/hangar-3/cover.webp' },
      'cover',
      { publicDir },
    );
    expect(photo).toEqual({ src: null, alt: 'Foto de Hangar 3', caption: 'Hangar 3' });
  });

  it('serviço na capa usa o ícone do tipo, mesmo com foto', () => {
    expect(
      resolveResourcePhoto({ ...base, name: 'Handling', type: 'HANDLING' }, 'cover', { publicDir }),
    ).toEqual({ src: null, alt: 'Handling', serviceIcon: 'HANDLING' });
  });

  it('caminho fora de public/ nunca é consultado nem devolvido', () => {
    for (const coverImage of [
      '/../../etc/passwd',
      'resources/x.webp',
      'https://evil.test/x.webp',
    ]) {
      expect(resolveResourcePhoto({ ...base, coverImage }, 'strip', { publicDir }).src).toBeNull();
    }
  });
});
