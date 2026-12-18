/** Tags de cache do web que a API pode invalidar (lista fechada do webhook `/api/revalidate`). */
export type WebCacheTag = 'slots' | 'resources';

/** Porta: invalida o cache público do Next (spec §10.4). Quem implementa decide o transporte. */
export abstract class WebCacheRevalidator {
  abstract revalidate(tags: WebCacheTag[]): Promise<void>;
}
