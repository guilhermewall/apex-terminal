import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import {
  processPhoto,
  buildManifest,
  mergeManifest,
  resolveDest,
  validateSources,
} from './process.mjs';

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

test('mergeManifest preserva entradas existentes e ordena', () => {
  const merged = mergeManifest({ '/b.webp': { width: 1 }, '/c.webp': { width: 1 } }, [
    { dest: 'a.webp', entry: { width: 2 } },
    { dest: 'b.webp', entry: { width: 9 } },
  ]);
  assert.deepEqual(Object.keys(merged), ['/a.webp', '/b.webp', '/c.webp']);
  assert.equal(merged['/b.webp'].width, 9);
  assert.equal(merged['/c.webp'].width, 1);
});

test('resolveDest rejeita caminhos que escapam da pasta de saida', () => {
  const out = path.resolve('/tmp/out');
  assert.equal(resolveDest(out, 'a/b.webp'), path.join(out, 'a/b.webp'));
  assert.throws(() => resolveDest(out, '../x.webp'), /resources|fora|escapa/);
  assert.throws(() => resolveDest(out, '/etc/x.webp'), /escapa/);
});

test('validateSources nomeia a entrada invalida', () => {
  const ok = {
    dest: 'a.webp',
    url: 'https://images.unsplash.com/x',
    page: 'https://unsplash.com/photos/x',
    author: 'A',
    license: 'Unsplash License',
    alt: 'Texto',
  };
  assert.doesNotThrow(() => validateSources([ok]));
  assert.throws(
    () => validateSources([ok, { ...ok, dest: 'b.webp', license: 'MIT' }]),
    /b\.webp.*license/,
  );
  assert.throws(() => validateSources([ok, { ...ok }]), /duplicad/);
  assert.throws(() => validateSources([{ ...ok, alt: '' }]), /a\.webp.*alt/);
});

test('sources.json real e valido', async () => {
  const raw = await readFile(new URL('./sources.json', import.meta.url), 'utf8');
  assert.doesNotThrow(() => validateSources(JSON.parse(raw)));
});
