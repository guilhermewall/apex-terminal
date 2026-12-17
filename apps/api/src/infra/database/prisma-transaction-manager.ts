import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TransactionManager } from '@/core/ports/transaction-manager';
import { PrismaService } from './prisma.service';

const TRANSACTION_OPTIONS = {
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
  maxWait: 5_000,
  timeout: 15_000,
} as const;

/**
 * Unidade de trabalho sobre `$transaction` interativa.
 *
 * Convenção (R10): se `work` RESOLVE, a transação confirma, inclusive quando o valor é um
 * `Either` left; só uma exceção desfaz. Use cases que precisam persistir algo e ainda assim
 * devolver erro de domínio (ex.: revogar a família de refresh tokens) dependem disso.
 */
@Injectable()
export class PrismaTransactionManager extends TransactionManager {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  run<T>(work: () => Promise<T>): Promise<T> {
    // Aninhado: reaproveita a transação externa em vez de abrir outra.
    if (this.prisma.transactionContext.getStore()) return work();
    return this.prisma.$transaction(
      (tx) => this.prisma.transactionContext.run(tx, work),
      TRANSACTION_OPTIONS,
    );
  }
}
