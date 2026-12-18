import { Global, Module } from '@nestjs/common';
import { TransactionManager } from '@/core/ports/transaction-manager';
import { PrismaTransactionManager } from './prisma-transaction-manager';
import { PrismaService } from './prisma.service';

@Global()
@Module({
  providers: [
    PrismaService,
    PrismaTransactionManager,
    { provide: TransactionManager, useExisting: PrismaTransactionManager },
  ],
  exports: [PrismaService, TransactionManager, PrismaTransactionManager],
})
export class DatabaseModule {}
