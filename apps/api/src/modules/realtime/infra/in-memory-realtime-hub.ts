import { type RealtimeEvent, realtimeEventSchema } from '@apex/contracts';
import { RealtimePublisher } from '../domain/realtime-publisher';

export type RealtimeListener = (event: RealtimeEvent) => void;

/** Streams simultâneos por usuário (valor fixo do tempo real). */
export const MAX_STREAMS_PER_USER = 5;

export interface InMemoryRealtimeHubOptions {
  maxPerUser?: number;
  /** Erro de um listener (ex.: socket que fechou no meio): registrado, sem afetar os outros. */
  onListenerError?: (error: unknown) => void;
}

/**
 * Hub de tempo real em memória do processo (instância única, spec §9). Cada stream SSE aberto é
 * uma inscrição; publicar entrega o evento a todas. O limite por usuário protege o processo de
 * um cliente que abre abas sem parar.
 */
export class InMemoryRealtimeHub extends RealtimePublisher {
  private readonly byUser = new Map<string, Set<RealtimeListener>>();
  private readonly maxPerUser: number;
  private readonly onListenerError: (error: unknown) => void;

  constructor(options: InMemoryRealtimeHubOptions = {}) {
    super();
    this.maxPerUser = options.maxPerUser ?? MAX_STREAMS_PER_USER;
    this.onListenerError = options.onListenerError ?? (() => undefined);
  }

  /** Inscreve e devolve a função que cancela; `null` quando o usuário já está no limite. */
  subscribe(userId: string, listener: RealtimeListener): (() => void) | null {
    const listeners = this.byUser.get(userId) ?? new Set<RealtimeListener>();
    if (listeners.size >= this.maxPerUser) return null;
    // Embrulha para que a mesma função inscrita duas vezes conte como duas inscrições.
    const entry: RealtimeListener = (event) => listener(event);
    listeners.add(entry);
    this.byUser.set(userId, listeners);
    return () => {
      listeners.delete(entry);
      if (listeners.size === 0 && this.byUser.get(userId) === listeners) this.byUser.delete(userId);
    };
  }

  subscriberCount(userId: string): number {
    return this.byUser.get(userId)?.size ?? 0;
  }

  /**
   * Valida contra o contrato uma vez por evento (não uma vez por stream): só as quatro chaves do
   * contrato chegam aos inscritos, mesmo que um publicador mande mais. Fora do contrato, lança.
   */
  publish(event: RealtimeEvent): void {
    const payload = realtimeEventSchema.parse(event);
    for (const listeners of this.byUser.values()) {
      for (const listener of listeners) {
        try {
          listener(payload);
        } catch (error) {
          this.onListenerError(error);
        }
      }
    }
  }
}
