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
