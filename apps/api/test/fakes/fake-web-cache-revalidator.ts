import { WebCacheRevalidator, type WebCacheTag } from '@/core/events/web-cache-revalidator';

/** Guarda as chamadas em vez de chamar o web: testes e e2e nunca fazem HTTP para WEB_URL. */
export class FakeWebCacheRevalidator extends WebCacheRevalidator {
  calls: WebCacheTag[][] = [];

  async revalidate(tags: WebCacheTag[]): Promise<void> {
    this.calls.push([...tags]);
  }
}
