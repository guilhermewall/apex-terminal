import 'server-only';
import { statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { ResourceResponse } from '@apex/contracts';
import { isServiceType } from '@/components/reservations/resource-icon';
import type {
  ResourcePhotoData,
  ResourcePhotoVariant,
} from '@/components/reservations/resource-photo';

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

/**
 * Decide no servidor o que o ResourcePhoto mostra (ruling P2): a foto, se o arquivo da capa já
 * está em public/ (as fotos chegam no Plano 5), senão o placeholder do protótipo com a legenda.
 * Serviços na capa usam o ícone do tipo, como no protótipo, mesmo que haja foto.
 */
export function resolveResourcePhoto(
  resource: Pick<ResourceResponse, 'name' | 'type' | 'coverImage'>,
  variant: ResourcePhotoVariant,
  { publicDir = join(process.cwd(), 'public') }: { publicDir?: string } = {},
): ResourcePhotoData {
  if (variant === 'cover' && isServiceType(resource.type)) {
    return { src: null, alt: resource.name, serviceIcon: resource.type };
  }
  return {
    src: existsInPublic(publicDir, resource.coverImage) ? resource.coverImage : null,
    alt: `Foto de ${resource.name}`,
    caption: resource.name,
  };
}

/**
 * Fotos da galeria do recurso (ResourceGallery.dc.html, MobileResource.dc.html), na ordem do
 * `gallery`; sem galeria, a capa vira a única foto. Mesma checagem de arquivo em public/ da capa:
 * o que ainda não existe (Plano 5) vira o placeholder. Sem legenda por foto até o Plano 5, o
 * texto alternativo e a legenda do placeholder são "{nome} — foto {i} de {n}". Serviços também
 * mostram as fotos aqui (o ícone do tipo é só da capa dos cards).
 */
export function resolveGalleryPhotos(
  resource: Pick<ResourceResponse, 'name' | 'coverImage' | 'gallery'>,
  { publicDir = join(process.cwd(), 'public') }: { publicDir?: string } = {},
): ResourcePhotoData[] {
  const paths = resource.gallery.length > 0 ? resource.gallery : [resource.coverImage];
  return paths.map((path, index) => {
    const alt = `${resource.name} — foto ${index + 1} de ${paths.length}`;
    return { src: existsInPublic(publicDir, path) ? path : null, alt, caption: alt };
  });
}

/** Foto cheia da Home (Home.dc.html:53): entra quando o arquivo existir em public/ (Plano 5). */
export const HOME_PHOTO = '/terminal/patio.webp';
const HOME_CAPTION = 'Terminal E — pátio ao entardecer, jato executivo no gate';

export function resolveHomePhoto({
  publicDir = join(process.cwd(), 'public'),
}: { publicDir?: string } = {}): ResourcePhotoData {
  return {
    src: existsInPublic(publicDir, HOME_PHOTO) ? HOME_PHOTO : null,
    alt: HOME_CAPTION,
    caption: HOME_CAPTION,
  };
}
