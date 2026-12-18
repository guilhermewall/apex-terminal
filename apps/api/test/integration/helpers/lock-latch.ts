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
 * Espera até `count` sessões deste banco estarem bloqueadas por outra sessão esperando um lock
 * (`wait_event_type = 'Lock'` e `pg_blocking_pids` não vazio). Consulta por uma conexão própria
 * do pool, fora de qualquer transação. Falha com mensagem clara se não acontecer em 5 s, ou já
 * na próxima volta se `abortIf` devolver um motivo.
 */
export async function waitUntilBlockedOnLock(
  prisma: PrismaClient,
  count = 1,
  abortIf: () => string | undefined = () => undefined,
): Promise<void> {
  const deadline = Date.now() + BLOCKED_TIMEOUT_MS;
  let blocked = 0;
  while (Date.now() < deadline) {
    const reason = abortIf();
    if (reason) throw new Error(`waitUntilBlockedOnLock: ${reason}`);
    const rows = await prisma.$queryRaw<{ blocked: number }[]>`
      SELECT count(*)::int AS blocked FROM pg_stat_activity
      WHERE datname = current_database()
        AND wait_event_type = 'Lock'
        AND cardinality(pg_blocking_pids(pid)) > 0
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
 *
 * Em qualquer falha (A termina sem pegar o lock, B termina sem esperar, ou o tempo estoura) o
 * detentor é liberado e as duas operações são aguardadas antes de relançar: nenhuma transação
 * fica pendurada e nenhuma rejeição escapa sem tratamento.
 */
export async function runWhileHoldingLock<A, B>(
  prisma: PrismaClient,
  latch: LockLatch,
  first: () => Promise<A>,
  second: () => Promise<B>,
): Promise<[A, B]> {
  const firstRun = first();
  let secondRun: Promise<B> | undefined;
  try {
    // Se `first` terminar sem chegar ao lock (ex.: left antes do FOR UPDATE), falha já.
    const endedWithoutLock = firstRun.then(() => {
      throw new Error('runWhileHoldingLock: a primeira operação terminou sem segurar o lock.');
    });
    endedWithoutLock.catch(() => undefined);
    await Promise.race([latch.locked, endedWithoutLock]);

    let secondSettled = false;
    secondRun = second();
    secondRun.then(
      () => (secondSettled = true),
      () => (secondSettled = true),
    );
    await waitUntilBlockedOnLock(prisma, 1, () =>
      secondSettled ? 'a segunda operação terminou sem esperar o lock da primeira.' : undefined,
    );
  } catch (error) {
    latch.release();
    await Promise.allSettled([firstRun, ...(secondRun ? [secondRun] : [])]);
    throw error;
  }
  latch.release();
  return Promise.all([firstRun, secondRun]);
}
