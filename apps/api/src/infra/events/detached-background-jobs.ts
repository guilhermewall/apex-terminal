import type { OnModuleDestroy } from '@nestjs/common';
import { BackgroundJobs } from '@/core/events/background-jobs';

export interface BackgroundJobsLogger {
  error(obj: Record<string, unknown>, message: string): void;
}

function pick<T extends 'string' | 'number'>(
  value: unknown,
  key: string,
  type: T,
): (T extends 'string' ? string : number) | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const found = (value as Record<string, unknown>)[key];
  return typeof found === type ? (found as T extends 'string' ? string : number) : undefined;
}

/**
 * Roda cada job destacado da requisição: `run` não espera, a falha vira uma linha de log e a
 * promessa fica guardada até terminar, para `drain()` (testes e desligamento) esperar por ela.
 * O log leva só o rótulo, nome, código e status do erro: a mensagem de um erro de integração pode
 * carregar o destinatário do e-mail (mesma política do log de falha pós-commit).
 */
export class DetachedBackgroundJobs extends BackgroundJobs implements OnModuleDestroy {
  private readonly pending = new Set<Promise<void>>();

  constructor(private readonly logger: BackgroundJobsLogger) {
    super();
  }

  run(label: string, job: () => Promise<void>): void {
    let started: Promise<void>;
    try {
      started = job();
    } catch (error) {
      started = Promise.reject(error);
    }
    const running: Promise<void> = started
      .catch((error: unknown) => {
        this.logger.error(
          {
            job: label,
            errName: pick(error, 'name', 'string'),
            errCode: pick(error, 'code', 'string'),
            status: pick(error, 'status', 'number'),
          },
          'Falha em trabalho em segundo plano',
        );
      })
      .finally(() => this.pending.delete(running));
    this.pending.add(running);
  }

  /** Espera até não sobrar nada, inclusive jobs agendados por outro job durante a espera. */
  async drain(): Promise<void> {
    while (this.pending.size > 0) await Promise.all([...this.pending]);
  }

  pendingCount(): number {
    return this.pending.size;
  }

  /**
   * Drena no fechamento do app (`app.close()`), antes que o Prisma desconecte: um e-mail ainda
   * em curso termina em vez de ser perdido. No SIGTERM quem chama é o `enableShutdownHooks` do main.ts.
   */
  async onModuleDestroy(): Promise<void> {
    await this.drain();
  }
}
