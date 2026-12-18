import 'server-only';
import {
  type LocalDate,
  type ResourceResponse,
  resourceResponse,
  slotResponse,
} from '@apex/contracts';
import { z } from 'zod';
import type { ResourcePhotoData } from '@/components/reservations/resource-photo';
import { publicCache } from '@/lib/api/cache-policy';
import { isApiError } from '@/lib/api/errors';
import { apiFetch } from '@/lib/api/server';
import { formatTime } from '@/lib/format/datetime';
import { resolveGalleryPhotos } from '@/lib/resources/photo';
import type { GalleryTime } from './gallery';
import type { PublicSearch } from './search';

export type ResourcePage = {
  resource: ResourceResponse;
  photos: ResourcePhotoData[];
  times: GalleryTime[];
  date: LocalDate;
  people: number;
};

/**
 * Loader da galeria do recurso (`/resources/[slug]`). Só endpoints públicos com `publicCache`:
 * o recurso e os horários do dia dele com `availability=all`, em que o único dado de ocupação é o
 * `available`. Nunca `/reservations` nem `/slots/board`. Slug desconhecido (404 da API) → `null`,
 * e a página chama `notFound()`; qualquer outra falha segue para o error boundary.
 */
export async function loadResourcePage(
  slug: string,
  search: Pick<PublicSearch, 'date' | 'people'>,
  now: Date,
): Promise<ResourcePage | null> {
  const resource = await fetchPublicResource(slug);
  if (!resource) return null;

  const slots = await apiFetch(
    `/slots?resourceId=${encodeURIComponent(resource.id)}&date=${search.date}&availability=all`,
    { schema: z.array(slotResponse), ...publicCache(['slots']) },
  );
  // O cache público vale 60 s: o que já começou sai de novo aqui, como na Home.
  const times = slots
    .filter((slot) => slot.resourceId === resource.id)
    .filter((slot) => new Date(slot.startsAt).getTime() > now.getTime())
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((slot): GalleryTime => {
      const start = formatTime(slot.startsAt);
      return {
        slotId: slot.id,
        label: `${start}–${formatTime(slot.endsAt)}`,
        start,
        available: slot.available,
      };
    });

  return {
    resource,
    photos: resolveGalleryPhotos(resource),
    times,
    date: search.date,
    people: search.people,
  };
}

/** `GET /resources/:idOrSlug`; 404 → `null`. Também dá o título da página (`generateMetadata`). */
export async function fetchPublicResource(slug: string): Promise<ResourceResponse | null> {
  try {
    return await apiFetch(`/resources/${encodeURIComponent(slug)}`, {
      schema: resourceResponse,
      ...publicCache(['resources']),
    });
  } catch (error) {
    if (isApiError(error) && error.status === 404) return null;
    throw error;
  }
}
