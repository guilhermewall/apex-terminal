import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  HOME_PHOTO,
  LOBBY_PHOTO,
  type PhotoManifest,
  resolveGalleryPhotos,
  resolveHomePhoto,
  resolveLobbyPhoto,
  resolveResourcePhoto,
} from './photo';

const base = {
  name: 'Gate E2',
  type: 'GATE' as const,
  coverImage: '/resources/gate-e2/cover.webp',
};

const entry = (alt: string, author = 'Fulano') => ({
  width: 1600,
  height: 1067,
  blurDataURL: 'data:image/webp;base64,AAAA',
  alt,
  credit: { author, url: 'https://unsplash.com/photos/abc', license: 'Unsplash License' },
});

/** public/ temporário com os arquivos pedidos (conteúdo qualquer: só a existência importa). */
function makePublic(files: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'apex-public-'));
  for (const file of files) {
    mkdirSync(join(dir, file, '..'), { recursive: true });
    writeFileSync(join(dir, file), 'x');
  }
  return dir;
}

describe('resolveResourcePhoto (server)', () => {
  let publicDir: string;
  const manifest: PhotoManifest = {
    '/resources/gate-e2/cover.webp': entry('Gate E2 — acesso ao pátio'),
    '/resources/hangar-3/cover.webp': entry('Hangar 3 — vista interna'),
  };

  beforeAll(() => {
    publicDir = makePublic(['resources/gate-e2/cover.webp']);
  });
  afterAll(() => rmSync(publicDir, { recursive: true, force: true }));

  it('foto existe e está no manifesto: src, alt e legenda da foto, blur, medidas e crédito', () => {
    expect(resolveResourcePhoto(base, 'strip', { publicDir, manifest })).toEqual({
      src: '/resources/gate-e2/cover.webp',
      alt: 'Gate E2 — acesso ao pátio',
      caption: 'Gate E2 — acesso ao pátio',
      width: 1600,
      height: 1067,
      blurDataURL: 'data:image/webp;base64,AAAA',
      credit: { author: 'Fulano', url: 'https://unsplash.com/photos/abc' },
    });
  });

  it('arquivo não existe (mesmo com entrada no manifesto): o placeholder de hoje, sem blur', () => {
    const photo = resolveResourcePhoto(
      { ...base, name: 'Hangar 3', type: 'HANGAR', coverImage: '/resources/hangar-3/cover.webp' },
      'cover',
      { publicDir, manifest },
    );
    expect(photo).toEqual({ src: null, alt: 'Foto de Hangar 3', caption: 'Hangar 3' });
  });

  it('arquivo existe sem entrada no manifesto: a foto, com o texto do placeholder', () => {
    expect(resolveResourcePhoto(base, 'strip', { publicDir, manifest: {} })).toEqual({
      src: '/resources/gate-e2/cover.webp',
      alt: 'Foto de Gate E2',
      caption: 'Gate E2',
    });
  });

  it('serviço na capa usa o ícone do tipo, mesmo com foto', () => {
    expect(
      resolveResourcePhoto({ ...base, name: 'Handling', type: 'HANDLING' }, 'cover', {
        publicDir,
        manifest,
      }),
    ).toEqual({ src: null, alt: 'Handling', serviceIcon: 'HANDLING' });
  });

  it('caminho fora de public/ nunca é consultado nem devolvido', () => {
    for (const coverImage of [
      '/../../etc/passwd',
      'resources/x.webp',
      'https://evil.test/x.webp',
    ]) {
      expect(
        resolveResourcePhoto({ ...base, coverImage }, 'strip', { publicDir, manifest }).src,
      ).toBeNull();
    }
  });

  it('sem opções, usa o manifesto e o public/ reais', () => {
    const photo = resolveResourcePhoto(base, 'strip');
    expect(photo.src).toBe('/resources/gate-e2/cover.webp');
    expect(photo.alt).toBe('Gate E2 — acesso ao pátio');
    expect(photo.blurDataURL).toMatch(/^data:image\/webp;base64,/);
  });
});

describe('resolveHomePhoto e resolveLobbyPhoto (server)', () => {
  const home = 'Terminal E — pátio ao entardecer, jato executivo no gate';
  const lobby = 'Terminal E — saguão principal ao amanhecer';
  const manifest: PhotoManifest = {
    [HOME_PHOTO]: entry('Pátio do manifesto', 'Autor do pátio'),
    [LOBBY_PHOTO]: entry('Saguão do manifesto', 'Autor do saguão'),
  };

  it('sem o arquivo, o placeholder com a legenda do protótipo', () => {
    const publicDir = makePublic([]);
    expect(resolveHomePhoto({ publicDir, manifest })).toEqual({
      src: null,
      alt: home,
      caption: home,
    });
    expect(resolveLobbyPhoto({ publicDir, manifest })).toEqual({
      src: null,
      alt: lobby,
      caption: lobby,
    });
    rmSync(publicDir, { recursive: true, force: true });
  });

  it('com o arquivo, a foto com o alt, o blur e o crédito do manifesto', () => {
    const publicDir = makePublic([HOME_PHOTO.slice(1), LOBBY_PHOTO.slice(1)]);
    expect(resolveHomePhoto({ publicDir, manifest })).toMatchObject({
      src: HOME_PHOTO,
      alt: 'Pátio do manifesto',
      blurDataURL: 'data:image/webp;base64,AAAA',
      credit: { author: 'Autor do pátio', url: 'https://unsplash.com/photos/abc' },
    });
    expect(resolveLobbyPhoto({ publicDir, manifest })).toMatchObject({
      src: LOBBY_PHOTO,
      alt: 'Saguão do manifesto',
      width: 1600,
      height: 1067,
    });
    rmSync(publicDir, { recursive: true, force: true });
  });
});

describe('resolveGalleryPhotos (server)', () => {
  let publicDir: string;
  const manifest: PhotoManifest = {
    '/resources/hangar-3/cover.webp': entry('Hangar 3 — vista interna'),
    '/resources/hangar-3/2.webp': entry('Hangar 3 — piso com marcações de posição'),
  };

  beforeAll(() => {
    publicDir = makePublic(['resources/hangar-3/cover.webp', 'resources/hangar-3/2.webp']);
  });
  afterAll(() => rmSync(publicDir, { recursive: true, force: true }));

  const hangar = {
    name: 'Hangar 3',
    type: 'HANGAR' as const,
    coverImage: '/resources/hangar-3/cover.webp',
    gallery: ['/resources/hangar-3/1.webp', '/resources/hangar-3/2.webp', '../../etc/passwd'],
  };

  it('a capa primeiro e depois a galeria; legenda do manifesto, placeholder onde falta arquivo', () => {
    const photos = resolveGalleryPhotos(hangar, { publicDir, manifest });
    expect(photos.map((p) => p.src)).toEqual([
      '/resources/hangar-3/cover.webp',
      null,
      '/resources/hangar-3/2.webp',
      null,
    ]);
    expect(photos.map((p) => p.caption)).toEqual([
      'Hangar 3 — vista interna',
      'Hangar 3 — foto 2 de 4',
      'Hangar 3 — piso com marcações de posição',
      'Hangar 3 — foto 4 de 4',
    ]);
    expect(photos[0]?.blurDataURL).toBe('data:image/webp;base64,AAAA');
    expect(photos[1]).toEqual({
      src: null,
      alt: 'Hangar 3 — foto 2 de 4',
      caption: 'Hangar 3 — foto 2 de 4',
    });
  });

  it('capa repetida na galeria aparece uma vez só', () => {
    const photos = resolveGalleryPhotos(
      { ...hangar, gallery: ['/resources/hangar-3/cover.webp', '/resources/hangar-3/2.webp'] },
      { publicDir, manifest },
    );
    expect(photos.map((p) => p.src)).toEqual([
      '/resources/hangar-3/cover.webp',
      '/resources/hangar-3/2.webp',
    ]);
  });

  it('serviço (galeria vazia): a capa é a única foto, sem o ícone do card', () => {
    const photos = resolveGalleryPhotos(
      { ...hangar, name: 'Handling', gallery: [] },
      { publicDir, manifest },
    );
    expect(photos).toHaveLength(1);
    expect(photos[0]).toMatchObject({ src: '/resources/hangar-3/cover.webp' });
    expect(photos[0]?.serviceIcon).toBeUndefined();
  });
});
