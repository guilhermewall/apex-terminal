// Baixa as fotos aprovadas (sources.json), converte para WebP e grava o manifesto.
// Tudo é processado em memória: os originais nunca são gravados em disco.
// Uma entrada pode ter `crop: { left, top, width, height }` (frações 0..1 do original), aplicado
// antes da redução: tira matrícula, logotipo ou marca sem trocar a foto aprovada.
//
// Uso: pnpm photos [--only <dest>] [--out <pasta>] [--manifest <arquivo>]
//   --only <dest>       processa só essa foto e MESCLA no manifesto existente
//                       (as demais entradas são preservadas).
//   --out <pasta>       pasta de saída das imagens (padrão: apps/web/public);
//                       útil para testar sem tocar no repositório.
//   --manifest <arq>    arquivo do manifesto (padrão: apps/web/src/lib/resources/photo-manifest.json).
// Os arquivos só são gravados depois que todas as fotos foram baixadas e convertidas.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';

const WIDTH = 1600;
const QUALITY = 78;
const BLUR_WIDTH = 16;

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');

/**
 * Imagem já orientada pelo EXIF e, se a entrada tem `crop`, recortada. O recorte vem em frações
 * (0..1) da imagem original, para não depender da resolução baixada: serve para tirar uma
 * matrícula, um logotipo ou uma marca sem trocar a foto aprovada.
 */
async function oriented(input, crop) {
  const { data, info } = await sharp(input).rotate().raw().toBuffer({ resolveWithObject: true });
  const raw = { raw: { width: info.width, height: info.height, channels: info.channels } };
  if (!crop) return sharp(data, raw);
  const left = Math.round(crop.left * info.width);
  const top = Math.round(crop.top * info.height);
  return sharp(data, raw).extract({
    left,
    top,
    width: Math.min(Math.round(crop.width * info.width), info.width - left),
    height: Math.min(Math.round(crop.height * info.height), info.height - top),
  });
}

export async function processPhoto(input, meta) {
  const base = await (await oriented(input, meta.crop)).png().toBuffer();
  const { data, info } = await sharp(base)
    .resize({ width: WIDTH, withoutEnlargement: true })
    .webp({ quality: QUALITY })
    .toBuffer({ resolveWithObject: true });

  const blur = await sharp(base)
    .resize({ width: BLUR_WIDTH })
    .webp({ quality: QUALITY })
    .toBuffer();

  return {
    webp: data,
    entry: {
      width: info.width,
      height: info.height,
      blurDataURL: `data:image/webp;base64,${blur.toString('base64')}`,
      alt: meta.alt,
      credit: { author: meta.author, url: meta.page, license: meta.license },
    },
  };
}

export function buildManifest(items) {
  const manifest = {};
  for (const { dest, entry } of [...items].sort((a, b) => (a.dest < b.dest ? -1 : 1))) {
    manifest[`/${dest}`] = entry;
  }
  return manifest;
}

export function mergeManifest(existing, items) {
  const merged = { ...existing };
  for (const { dest, entry } of items) merged[`/${dest}`] = entry;
  return Object.fromEntries(Object.entries(merged).sort(([a], [b]) => (a < b ? -1 : 1)));
}

export function resolveDest(outDir, dest) {
  const root = path.resolve(outDir);
  const target = path.resolve(root, dest);
  if (!target.startsWith(root + path.sep)) {
    throw new Error(`${dest}: caminho escapa da pasta de saída`);
  }
  return target;
}

const LICENSES = ['Unsplash License', 'Pexels License'];

function validateCrop(crop, name) {
  const keys = ['left', 'top', 'width', 'height'];
  const fail = () => {
    throw new Error(
      `sources.json, ${name}: crop inválido (frações 0..1 em left, top, width, height)`,
    );
  };
  if (typeof crop !== 'object' || crop === null) fail();
  for (const key of keys) {
    const v = crop[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1) fail();
  }
  if (crop.width === 0 || crop.height === 0) fail();
  if (crop.left + crop.width > 1 + 1e-9 || crop.top + crop.height > 1 + 1e-9) fail();
}

export function validateSources(sources) {
  if (!Array.isArray(sources) || sources.length === 0) {
    throw new Error('sources.json deve ser uma lista não vazia');
  }
  const seen = new Set();
  sources.forEach((s, i) => {
    const name = s?.dest ?? `#${i}`;
    for (const key of ['dest', 'url', 'page', 'author', 'license', 'alt']) {
      if (typeof s?.[key] !== 'string' || s[key].trim() === '') {
        throw new Error(`sources.json, ${name}: campo ${key} ausente ou vazio`);
      }
    }
    if (!LICENSES.includes(s.license)) {
      throw new Error(`sources.json, ${name}: license inválida (${s.license})`);
    }
    if (!s.url.startsWith('https://') || !s.page.startsWith('https://')) {
      throw new Error(`sources.json, ${name}: url e page devem ser https`);
    }
    if (s.crop !== undefined) validateCrop(s.crop, name);
    if (seen.has(s.dest)) throw new Error(`sources.json: dest duplicado (${s.dest})`);
    seen.add(s.dest);
    resolveDest('/out', s.dest);
  });
}

async function download(source) {
  const res = await fetch(source.url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${source.dest}: download falhou (HTTP ${res.status})`);
  const type = res.headers.get('content-type') ?? '';
  if (!type.startsWith('image/')) {
    throw new Error(`${source.dest}: content-type inesperado (${type || 'vazio'})`);
  }
  return Buffer.from(await res.arrayBuffer());
}

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : process.argv[i + 1];
}

async function main() {
  const only = arg('--only');
  const outDir = path.resolve(arg('--out', path.join(root, 'apps/web/public')));
  const manifestPath = path.resolve(
    arg('--manifest', path.join(root, 'apps/web/src/lib/resources/photo-manifest.json')),
  );
  const all = JSON.parse(await readFile(path.join(here, 'sources.json'), 'utf8'));
  validateSources(all);
  const sources = only ? all.filter((s) => s.dest === only) : all;
  if (sources.length === 0) throw new Error('nenhuma foto para processar');

  const items = [];
  const files = [];
  let total = 0;
  for (const source of sources) {
    const target = resolveDest(outDir, source.dest);
    const { webp, entry } = await processPhoto(await download(source), source);
    items.push({ dest: source.dest, entry });
    files.push({ target, webp });
    total += webp.length;
    console.log(`${source.dest}  ${(webp.length / 1024).toFixed(0)} KB`);
  }

  for (const { target, webp } of files) {
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, webp);
  }
  let manifest;
  if (only) {
    const existing = JSON.parse(await readFile(manifestPath, 'utf8').catch(() => '{}'));
    manifest = mergeManifest(existing, items);
  } else {
    manifest = buildManifest(items);
  }
  await mkdir(path.dirname(manifestPath), { recursive: true });
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`${items.length} fotos, ${(total / 1024 / 1024).toFixed(2)} MB no total`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
