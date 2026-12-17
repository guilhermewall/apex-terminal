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
 *
 * Violação de constraint do banco aborta a transação do Postgres: os repositórios devem deixar
 * o erro propagar (mapeado para um DomainError tipado) e nunca capturá-lo dentro de `run` para
 * devolver um left. O use case converte o erro em left FORA do `run`.
 */
@Injectable()
export class PrismaTransactionManager extends TransactionManager {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  run<T>(work: () => Promise<T>): Promise<T> {
    // Aninhado: reaproveita a transação externa em vez de abrir outra.
    if (this.prisma.activeTransaction()) return work();
    return this.prisma.$transaction(async (tx) => {
      const holder = { tx, open: true };
      try {
        return await this.prisma.transactionContext.run(holder, work);
      } finally {
        holder.open = false;
      }
    }, TRANSACTION_OPTIONS);
  }
}
