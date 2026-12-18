import 'server-only';
import { statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { ResourceResponse } from '@apex/contracts';
import { isServiceType } from '@/components/reservations/resource-icon';
import type {
  ResourcePhotoData,
  ResourcePhotoVariant,
} from '@/components/reservations/resource-photo';
import photoManifest from './photo-manifest.json';

/** O arquivo existe dentro de public/? Caminhos fora dele (../, absolutos, URLs) contam como não. */
export function existsInPublic(publicDir: string, urlPath: string): boolean {
  if (!urlPath.startsWith('/') || urlPath.startsWith('//')) return false;
  const root = resolve(publicDir);
  const file = resolve(join(root, urlPath));
  if (!file.startsWith(root + sep)) return false;
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

type ManifestEntry = (typeof photoManifest)[keyof typeof photoManifest];

/**
 * Manifesto das fotos (scripts/photos/process.mjs): por caminho público, as medidas, a miniatura
 * de 16px do `placeholder="blur"`, o texto alternativo e o crédito de cada arquivo.
 */
export type PhotoManifest = Record<string, ManifestEntry>;

type Options = { publicDir?: string; manifest?: PhotoManifest };

const defaults = (options: Options) => ({
  publicDir: options.publicDir ?? join(process.cwd(), 'public'),
  manifest: options.manifest ?? (photoManifest as PhotoManifest),
});

/**
 * Uma foto pelo caminho público. O arquivo em public/ decide se ela aparece (a rede de segurança
 * do Review Focus 1: entrada no manifesto sem arquivo continua placeholder); o manifesto dá o
 * texto alternativo, que também é a legenda, o blur, as medidas e o crédito. Sem arquivo, o
 * placeholder com o texto de antes (`fallback`).
 */
function photoAt(
  path: string,
  fallback: { alt: string; caption: string },
  options: Options,
): ResourcePhotoData {
  const { publicDir, manifest } = defaults(options);
  if (!existsInPublic(publicDir, path)) return { src: null, ...fallback };
  const entry = Object.hasOwn(manifest, path) ? manifest[path] : undefined;
  if (!entry) return { src: path, ...fallback };
  return {
    src: path,
    alt: entry.alt,
    caption: entry.alt,
    width: entry.width,
    height: entry.height,
    blurDataURL: entry.blurDataURL,
    credit: { author: entry.credit.author, url: entry.credit.url },
  };
}

/**
 * Decide no servidor o que o ResourcePhoto mostra (ruling P2): a foto da capa, se o arquivo está
 * em public/, com a legenda e o blur do manifesto; senão o placeholder do protótipo com o nome.
 * Serviços na capa usam o ícone do tipo, como no protótipo, mesmo que haja foto.
 */
export function resolveResourcePhoto(
  resource: Pick<ResourceResponse, 'name' | 'type' | 'coverImage'>,
  variant: ResourcePhotoVariant,
  options: Options = {},
): ResourcePhotoData {
  if (variant === 'cover' && isServiceType(resource.type)) {
    return { src: null, alt: resource.name, serviceIcon: resource.type };
  }
  return photoAt(
    resource.coverImage,
    { alt: `Foto de ${resource.name}`, caption: resource.name },
    options,
  );
}

/**
 * Fotos da galeria do recurso (ResourceGallery.dc.html, MobileResource.dc.html): a capa primeiro,
 * depois o `gallery` na ordem (sem repetir a capa). Espaços têm capa + 2 fotos; serviços, só a
 * capa. Cada foto leva a legenda do manifesto; a que não tem arquivo vira o placeholder com
 * "{nome} — foto {i} de {n}". Serviços também mostram a foto aqui (o ícone é só da capa dos cards).
 */
export function resolveGalleryPhotos(
  resource: Pick<ResourceResponse, 'name' | 'coverImage' | 'gallery'>,
  options: Options = {},
): ResourcePhotoData[] {
  const paths = [...new Set([resource.coverImage, ...resource.gallery])];
  return paths.map((path, index) => {
    const alt = `${resource.name} — foto ${index + 1} de ${paths.length}`;
    return photoAt(path, { alt, caption: alt }, options);
  });
}

/** Foto cheia da Home (Home.dc.html:53), atrás da faixa de abertura. */
export const HOME_PHOTO = '/terminal/patio.webp';
const HOME_CAPTION = 'Terminal E — pátio ao entardecer, jato executivo no gate';

export function resolveHomePhoto(options: Options = {}): ResourcePhotoData {
  return photoAt(HOME_PHOTO, { alt: HOME_CAPTION, caption: HOME_CAPTION }, options);
}

/** Foto do saguão no login (Main.dc.html, MobileLogin.dc.html), decorativa. */
export const LOBBY_PHOTO = '/terminal/saguao.webp';
const LOBBY_CAPTION = 'Terminal E — saguão principal ao amanhecer';

export function resolveLobbyPhoto(options: Options = {}): ResourcePhotoData {
  return photoAt(LOBBY_PHOTO, { alt: LOBBY_CAPTION, caption: LOBBY_CAPTION }, options);
}
