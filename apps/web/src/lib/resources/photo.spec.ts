import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HOME_PHOTO, resolveGalleryPhotos, resolveHomePhoto, resolveResourcePhoto } from './photo';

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

describe('resolveHomePhoto (server)', () => {
  let publicDir: string;
  const caption = 'Terminal E — pátio ao entardecer, jato executivo no gate';

  beforeAll(() => {
    publicDir = mkdtempSync(join(tmpdir(), 'apex-public-'));
  });
  afterAll(() => rmSync(publicDir, { recursive: true, force: true }));

  it('sem o arquivo (Plano 5), o placeholder com a legenda do protótipo', () => {
    expect(resolveHomePhoto({ publicDir })).toEqual({ src: null, alt: caption, caption });
  });

  it('com o arquivo em public/, a foto com a legenda como texto alternativo', () => {
    mkdirSync(join(publicDir, 'terminal'), { recursive: true });
    writeFileSync(join(publicDir, HOME_PHOTO), 'x');
    expect(resolveHomePhoto({ publicDir })).toEqual({ src: HOME_PHOTO, alt: caption, caption });
  });
});

describe('resolveGalleryPhotos (server)', () => {
  let publicDir: string;

  beforeAll(() => {
    publicDir = mkdtempSync(join(tmpdir(), 'apex-public-'));
    mkdirSync(join(publicDir, 'resources/hangar-3'), { recursive: true });
    writeFileSync(join(publicDir, 'resources/hangar-3/2.webp'), 'x');
  });
  afterAll(() => rmSync(publicDir, { recursive: true, force: true }));

  const hangar = {
    name: 'Hangar 3',
    type: 'HANGAR' as const,
    coverImage: '/resources/hangar-3/cover.webp',
    gallery: ['/resources/hangar-3/1.webp', '/resources/hangar-3/2.webp', '../../etc/passwd'],
  };

  it('uma foto por item da galeria, na ordem, com alt "{nome} — foto {i} de {n}"', () => {
    expect(resolveGalleryPhotos(hangar, { publicDir })).toEqual([
      { src: null, alt: 'Hangar 3 — foto 1 de 3', caption: 'Hangar 3 — foto 1 de 3' },
      {
        src: '/resources/hangar-3/2.webp',
        alt: 'Hangar 3 — foto 2 de 3',
        caption: 'Hangar 3 — foto 2 de 3',
      },
      { src: null, alt: 'Hangar 3 — foto 3 de 3', caption: 'Hangar 3 — foto 3 de 3' },
    ]);
  });

  it('serviço mostra as fotos da galeria (não o ícone da capa)', () => {
    const handling = {
      name: 'Handling',
      type: 'HANDLING' as const,
      coverImage: '/resources/handling/cover.webp',
      gallery: ['/resources/handling/1.webp', '/resources/handling/2.webp'],
    };
    const photos = resolveGalleryPhotos(handling, { publicDir });
    expect(photos).toHaveLength(2);
    expect(photos.every((photo) => photo.serviceIcon === undefined)).toBe(true);
  });

  it('galeria vazia: a capa vira a única foto', () => {
    expect(resolveGalleryPhotos({ ...hangar, gallery: [] }, { publicDir })).toEqual([
      { src: null, alt: 'Hangar 3 — foto 1 de 1', caption: 'Hangar 3 — foto 1 de 1' },
    ]);
  });
});
