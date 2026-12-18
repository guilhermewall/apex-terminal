/** Opções de cache do `fetch` que o `apiFetch` aceita. */
export type FetchCacheOptions = {
  cache?: RequestCache;
  next?: { revalidate?: number | false; tags?: string[] };
};

/**
 * Dado público (sem token): pode entrar no Data Cache compartilhado do Next, com tags para
 * revalidação sob demanda.
 */
export function publicCache(tags: string[], revalidateSeconds = 60): FetchCacheOptions {
  return { next: { revalidate: revalidateSeconds, tags } };
}

/** Dado ligado a um usuário: nunca é guardado no cache compartilhado. */
export function privateNoStore(): FetchCacheOptions {
  return { cache: 'no-store' };
}

/** Verdadeiro se as opções pedem qualquer forma de cache compartilhado. */
export function usesSharedCache(options: FetchCacheOptions): boolean {
  return (
    options.cache === 'force-cache' ||
    options.next?.revalidate !== undefined ||
    options.next?.tags !== undefined
  );
}
