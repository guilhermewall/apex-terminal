import { WebCacheRevalidator, type WebCacheTag } from '@/core/events/web-cache-revalidator';

/** Janela de agrupamento e timeout (valores fixos do tempo real). */
const BATCH_WINDOW_MS = 250;
const TIMEOUT_MS = 3_000;

export interface HttpWebCacheRevalidatorOptions {
  webUrl: string;
  secret: string;
  fetch?: typeof fetch;
  batchWindowMs?: number;
  timeoutMs?: number;
}

/** Causa da falha, fixa e sem dado pessoal: é o `errCode` que o log de BackgroundJobs mostra. */
export type WebCacheRevalidationErrorCode = 'TIMEOUT' | 'NETWORK' | 'HTTP_STATUS';

/** Falha do webhook: `status` quando o web respondeu fora de 2xx; sem status em timeout ou rede. */
export class WebCacheRevalidationError extends Error {
  override readonly name = 'WebCacheRevalidationError';

  constructor(
    message: string,
    readonly code: WebCacheRevalidationErrorCode,
    readonly status?: number,
    options?: { cause?: unknown },
  ) {
    super(message, options);
  }
}

interface Batch {
  tags: Set<WebCacheTag>;
  promise: Promise<void>;
}

/**
 * `POST {WEB_URL}/api/revalidate` com `x-apex-revalidate-secret`. Uma rajada (confirmar com três
 * pedidos em conflito gera quatro eventos) vira uma só requisição: as chamadas dentro de 250 ms
 * se juntam, com a união das tags, e todas resolvem ou rejeitam com o resultado dela.
 */
export class HttpWebCacheRevalidator extends WebCacheRevalidator {
  private readonly url: string;
  private readonly fetchFn: typeof fetch;
  private readonly batchWindowMs: number;
  private readonly timeoutMs: number;
  private batch: Batch | null = null;

  constructor(private readonly options: HttpWebCacheRevalidatorOptions) {
    super();
    this.url = `${options.webUrl.replace(/\/+$/, '')}/api/revalidate`;
    this.fetchFn = options.fetch ?? fetch;
    this.batchWindowMs = options.batchWindowMs ?? BATCH_WINDOW_MS;
    this.timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  }

  revalidate(tags: WebCacheTag[]): Promise<void> {
    if (!this.batch) {
      const pendingTags = new Set<WebCacheTag>();
      const promise = new Promise<void>((resolve, reject) => {
        setTimeout(() => {
          this.batch = null;
          this.send([...pendingTags]).then(resolve, reject);
        }, this.batchWindowMs);
      });
      this.batch = { tags: pendingTags, promise };
    }
    for (const tag of tags) this.batch.tags.add(tag);
    return this.batch.promise;
  }

  private async send(tags: WebCacheTag[]): Promise<void> {
    let response: Response;
    try {
      response = await this.fetchFn(this.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-apex-revalidate-secret': this.options.secret,
        },
        body: JSON.stringify({ tags }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      throw new WebCacheRevalidationError(
        timedOut
          ? `Revalidação do cache: tempo esgotado (${this.timeoutMs} ms)`
          : 'Revalidação do cache: falha de rede',
        timedOut ? 'TIMEOUT' : 'NETWORK',
        undefined,
        { cause: error },
      );
    }
    if (!response.ok) {
      throw new WebCacheRevalidationError(
        `Revalidação do cache: o web respondeu ${response.status}`,
        'HTTP_STATUS',
        response.status,
      );
    }
  }
}
