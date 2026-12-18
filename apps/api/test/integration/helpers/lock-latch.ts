import type { PrismaClient } from '@prisma/client';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import { PrismaSlotsRepository } from '@/modules/slots/infra/database/repositories/prisma-slots';

/**
 * Barreira controlada pelo teste para ordenar duas transações reais sem depender de tempo.
 *
 * O detentor sinaliza `locked` assim que pega o lock do slot e fica parado em `release()`
 * até o teste liberar. Assim "A chegou primeiro" é um fato, não uma aposta em `sleep`.
 */
export class LockLatch {
  readonly locked: Promise<void>;
  private readonly released: Promise<void>;
  private signalLocked!: () => void;
  private signalReleased!: () => void;

  constructor() {
    this.locked = new Promise((resolve) => (this.signalLocked = resolve));
    this.released = new Promise((resolve) => (this.signalReleased = resolve));
  }

  /** Chamado pelo detentor, dentro da transação, logo depois de adquirir o lock. */
  async hold(): Promise<void> {
    this.signalLocked();
    await this.released;
  }

  /** Deixa o detentor seguir (e confirmar ou desfazer a transação). */
  release(): void {
    this.signalReleased();
  }
}

/**
 * `PrismaSlotsRepository` que, com um latch, segura o lock do slot (`SELECT ... FOR UPDATE`)
 * até o teste liberar. Sem latch se comporta como o repositório real.
 */
export class LatchedSlotsRepository extends PrismaSlotsRepository {
  latch: LockLatch | null = null;

  override async findByIdForUpdate(id: string): Promise<Slot | null> {
    const slot = await super.findByIdForUpdate(id);
    if (this.latch) await this.latch.hold();
    return slot;
  }
}

const POLL_INTERVAL_MS = 10;
const BLOCKED_TIMEOUT_MS = 5_000;

/**
 * Espera até `count` sessões deste banco estarem bloqueadas esperando um lock de linha
 * (`pg_stat_activity.wait_event_type = 'Lock'`). Consulta por uma conexão própria do pool,
 * fora de qualquer transação, e falha com mensagem clara se não acontecer em 5 s.
 */
export async function waitUntilBlockedOnLock(prisma: PrismaClient, count = 1): Promise<void> {
  const deadline = Date.now() + BLOCKED_TIMEOUT_MS;
  let blocked = 0;
  while (Date.now() < deadline) {
    const rows = await prisma.$queryRaw<{ blocked: number }[]>`
      SELECT count(*)::int AS blocked FROM pg_stat_activity
      WHERE datname = current_database()
        AND wait_event_type = 'Lock'
        AND pid <> pg_backend_pid()`;
    blocked = rows[0]?.blocked ?? 0;
    if (blocked >= count) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(
    `waitUntilBlockedOnLock: esperava ${count} sessão(ões) bloqueada(s) em lock, ` +
      `vi ${blocked} após ${BLOCKED_TIMEOUT_MS} ms. A segunda operação não chegou a esperar o lock.`,
  );
}

/**
 * Roda `first` até ela segurar o lock (via `latch`), dispara `second`, espera `second` de fato
 * bloquear no lock de `first` e só então libera. Devolve os dois resultados na ordem dada.
 * Se a espera falhar, libera o detentor mesmo assim para não deixar a transação pendurada.
 */
export async function runWhileHoldingLock<A, B>(
  prisma: PrismaClient,
  latch: LockLatch,
  first: () => Promise<A>,
  second: () => Promise<B>,
): Promise<[A, B]> {
  const firstRun = first();
  // Se `first` terminar sem chegar ao lock (ex.: left antes do FOR UPDATE), falha já, sem pendurar.
  const endedWithoutLock = firstRun.then(() => {
    throw new Error('runWhileHoldingLock: a primeira operação terminou sem segurar o lock.');
  });
  endedWithoutLock.catch(() => undefined);
  await Promise.race([latch.locked, endedWithoutLock]);
  const secondRun = second();
  try {
    await waitUntilBlockedOnLock(prisma);
  } finally {
    latch.release();
  }
  return Promise.all([firstRun, secondRun]);
}
