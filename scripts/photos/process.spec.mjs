import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { processPhoto, buildManifest } from './process.mjs';

const meta = {
  dest: 'resources/x/cover.webp',
  alt: 'Sala de teste',
  author: 'Fulano',
  page: 'https://unsplash.com/photos/abc',
  license: 'Unsplash License',
};

function synthetic(width, height) {
  return sharp({
    create: { width, height, channels: 3, background: { r: 200, g: 80, b: 40 } },
  })
    .jpeg()
    .toBuffer();
}

test('reduz 2400px para 1600px de largura, WebP, altura proporcional', async () => {
  const { webp, entry } = await processPhoto(await synthetic(2400, 1200), meta);
  const info = await sharp(webp).metadata();
  assert.equal(info.format, 'webp');
  assert.equal(info.width, 1600);
  assert.equal(info.height, 800);
  assert.equal(entry.width, 1600);
  assert.equal(entry.height, 800);
});

test('nao amplia imagem menor que 1600px', async () => {
  const { webp, entry } = await processPhoto(await synthetic(800, 600), meta);
  const info = await sharp(webp).metadata();
  assert.equal(info.width, 800);
  assert.equal(entry.width, 800);
  assert.equal(entry.height, 600);
});

test('blurDataURL tem prefixo WebP e 16px de largura', async () => {
  const { entry } = await processPhoto(await synthetic(2400, 1200), meta);
  const prefix = 'data:image/webp;base64,';
  assert.ok(entry.blurDataURL.startsWith(prefix));
  const buf = Buffer.from(entry.blurDataURL.slice(prefix.length), 'base64');
  assert.equal((await sharp(buf).metadata()).width, 16);
});

test('entry carrega alt e credito; saida sem EXIF', async () => {
  const { webp, entry } = await processPhoto(await synthetic(2400, 1200), meta);
  assert.equal(entry.alt, meta.alt);
  assert.deepEqual(entry.credit, {
    author: meta.author,
    url: meta.page,
    license: meta.license,
  });
  assert.equal((await sharp(webp).metadata()).exif, undefined);
});

test('buildManifest ordena chaves e usa barra inicial', () => {
  const manifest = buildManifest([
    { dest: 'terminal/patio.webp', entry: { width: 1 } },
    { dest: 'resources/a/cover.webp', entry: { width: 2 } },
  ]);
  assert.deepEqual(Object.keys(manifest), ['/resources/a/cover.webp', '/terminal/patio.webp']);
});
