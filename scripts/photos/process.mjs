// Baixa as fotos aprovadas (sources.json), converte para WebP e grava o manifesto.
// Uso: pnpm photos [--only <dest>] [--out <pasta>] [--manifest <arquivo>]
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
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

async function download(source, dir) {
  const res = await fetch(source.url);
  if (!res.ok) throw new Error(`${source.dest}: download falhou (HTTP ${res.status})`);
  const type = res.headers.get('content-type') ?? '';
  if (!type.startsWith('image/')) {
    throw new Error(`${source.dest}: content-type inesperado (${type || 'vazio'})`);
  }
  const file = path.join(dir, source.dest.replaceAll('/', '__'));
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(file, buf);
  return buf;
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
  const sources = only ? all.filter((s) => s.dest === only) : all;
  if (sources.length === 0) throw new Error('nenhuma foto para processar');

  const tmp = await mkdtemp(path.join(tmpdir(), 'apex-photos-'));
  const items = [];
  let total = 0;
  try {
    for (const source of sources) {
      const original = await download(source, tmp);
      const { webp, entry } = await processPhoto(original, source);
      const target = path.join(outDir, source.dest);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, webp);
      items.push({ dest: source.dest, entry });
      total += webp.length;
      console.log(`${source.dest}  ${(webp.length / 1024).toFixed(0)} KB`);
    }
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }

  await mkdir(path.dirname(manifestPath), { recursive: true });
  await writeFile(manifestPath, `${JSON.stringify(buildManifest(items), null, 2)}\n`);
  console.log(`${items.length} fotos, ${(total / 1024 / 1024).toFixed(2)} MB no total`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
