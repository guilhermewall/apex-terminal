import { TransactionManager } from '../../src/core/ports/transaction-manager';

export class InMemoryTransactionManager extends TransactionManager {
  async run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}
