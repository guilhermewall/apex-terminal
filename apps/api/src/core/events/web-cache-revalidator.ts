import type { WebCacheTag } from '@apex/contracts';

export type { WebCacheTag };

/** Porta: invalida o cache público do Next (spec §10.4). Quem implementa decide o transporte. */
export abstract class WebCacheRevalidator {
  abstract revalidate(tags: WebCacheTag[]): Promise<void>;
}
