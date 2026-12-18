import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DomainEvents } from '@/core/events/domain-events';
import { PrismaService } from '@/infra/database/prisma.service';
import { PrismaTransactionManager } from '@/infra/database/prisma-transaction-manager';
import { createTestApp } from './helpers/create-test-app';
import { LatchedSlotsRepository, LockLatch, runWhileHoldingLock } from './helpers/lock-latch';
import { resetDatabase } from './helpers/reset-database';
import { seedResource, seedSlot, seedUser } from './helpers/seed';

/** O próprio helper de ordenação: falhas precisam ser rápidas, claras e sem transação pendurada. */
describe('runWhileHoldingLock', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let slotId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const userId = (await seedUser(prisma)).id;
    const resource = await seedResource(prisma, { capacity: null });
    slotId = (
      await seedSlot(prisma, resource.id, userId, '2030-01-15T10:00:00Z', '2030-01-15T11:00:00Z')
    ).id;
  });

  /** Uma transação real que trava o slot e segura o lock no latch. */
  function holder() {
    const slots = new LatchedSlotsRepository(prisma, new DomainEvents());
    const latch = (slots.latch = new LockLatch());
    const tm = app.get(PrismaTransactionManager);
    let finished = false;
    const run = () =>
      tm.run(async () => {
        await slots.findByIdForUpdate(slotId);
        finished = true;
        return 'A';
      });
    return { latch, run, finished: () => finished };
  }

  it('segunda operação que termina sem esperar o lock falha na hora, e o detentor é liberado', async () => {
    const a = holder();
    const started = Date.now();

    await expect(
      runWhileHoldingLock(prisma, a.latch, a.run, async () => 'B sem tocar no banco'),
    ).rejects.toThrow(/segunda operação terminou sem esperar o lock/);

    expect(Date.now() - started).toBeLessThan(2_000);
    expect(a.finished()).toBe(true);
  });

  it('caminho feliz: B bloqueia no lock de A e os dois terminam na ordem', async () => {
    const a = holder();
    const b = () =>
      app.get(PrismaTransactionManager).run(async () => {
        await new LatchedSlotsRepository(prisma, new DomainEvents()).findByIdForUpdate(slotId);
        return a.finished();
      });

    const [first, aWasDoneWhenBLocked] = await runWhileHoldingLock(prisma, a.latch, a.run, b);

    expect(first).toBe('A');
    expect(aWasDoneWhenBLocked).toBe(true);
  });
});
