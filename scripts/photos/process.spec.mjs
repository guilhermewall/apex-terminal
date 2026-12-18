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

// Recorte opcional (crop) por foto: frações 0..1 da imagem original, já orientada pelo EXIF.
// Existe para tirar da foto uma matrícula, um logotipo ou uma marca sem trocar a foto aprovada.
async function halves() {
  // Metade esquerda vermelha, metade direita azul, 2400x1200.
  const left = await sharp({
    create: { width: 1200, height: 1200, channels: 3, background: { r: 255, g: 0, b: 0 } },
  })
    .png()
    .toBuffer();
  return sharp({
    create: { width: 2400, height: 1200, channels: 3, background: { r: 0, g: 0, b: 255 } },
  })
    .composite([{ input: left, left: 0, top: 0 }])
    .jpeg({ quality: 95 })
    .toBuffer();
}

test('crop recorta antes de reduzir: só a metade direita, 1200x1200', async () => {
  const crop = { left: 0.5, top: 0, width: 0.5, height: 1 };
  const { webp, entry } = await processPhoto(await halves(), { ...meta, crop });
  const info = await sharp(webp).metadata();
  assert.equal(info.width, 1200);
  assert.equal(info.height, 1200);
  assert.equal(entry.width, 1200);
  assert.equal(entry.height, 1200);
  const { dominant } = await sharp(webp).stats();
  assert.ok(dominant.b > 200 && dominant.r < 60, `cor dominante ${JSON.stringify(dominant)}`);
});

test('crop vale também para o blurDataURL', async () => {
  const crop = { left: 0, top: 0, width: 0.5, height: 1 };
  const { entry } = await processPhoto(await halves(), { ...meta, crop });
  const buf = Buffer.from(entry.blurDataURL.split(',')[1], 'base64');
  const { dominant } = await sharp(buf).stats();
  assert.ok(dominant.r > 200 && dominant.b < 60, `cor dominante ${JSON.stringify(dominant)}`);
  assert.equal((await sharp(buf).metadata()).height, 16);
});

test('validateSources rejeita crop fora de 0..1 e nomeia a entrada', () => {
  const ok = {
    dest: 'a.webp',
    url: 'https://images.unsplash.com/x',
    page: 'https://unsplash.com/photos/x',
    author: 'A',
    license: 'Unsplash License',
    alt: 'Texto',
  };
  assert.doesNotThrow(() =>
    validateSources([{ ...ok, crop: { left: 0.1, top: 0.2, width: 0.9, height: 0.8 } }]),
  );
  for (const crop of [
    { left: 0.5, top: 0, width: 0.6, height: 1 },
    { left: 0, top: 0, width: 0, height: 1 },
    { left: -0.1, top: 0, width: 0.5, height: 1 },
    { left: 0, top: 0, width: 1 },
    'meio',
  ]) {
    assert.throws(() => validateSources([{ ...ok, crop }]), /a\.webp.*crop/);
  }
});
