import { TransactionManager } from '@/core/ports/transaction-manager';

/** Registra o destino de cada `run`: resolveu (commit) ou lançou (rollback), como o Prisma. */
export class TrackingTransactionManager extends TransactionManager {
  commits = 0;
  rollbacks = 0;

  async run<T>(work: () => Promise<T>): Promise<T> {
    try {
      const result = await work();
      this.commits += 1;
      return result;
    } catch (error) {
      this.rollbacks += 1;
      throw error;
    }
  }
}
