// Baixa as fotos aprovadas (sources.json), converte para WebP e grava o manifesto.
// Tudo é processado em memória: os originais nunca são gravados em disco.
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

export async function processPhoto(input, meta) {
  const { data, info } = await sharp(input)
    .rotate()
    .resize({ width: WIDTH, withoutEnlargement: true })
    .webp({ quality: QUALITY })
    .toBuffer({ resolveWithObject: true });

  const blur = await sharp(input)
    .rotate()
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
