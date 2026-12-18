import { ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@/infra/database/prisma.service';
import { HealthController } from './health.controller';

const controllerWith = (queryRaw: () => Promise<unknown>) =>
  new HealthController({ $queryRaw: queryRaw } as unknown as PrismaService);

describe('HealthController', () => {
  it('responde ok quando o SELECT 1 funciona', async () => {
    await expect(controllerWith(async () => [{ '?column?': 1 }]).check()).resolves.toEqual({
      status: 'ok',
      db: 'ok',
    });
  });

  it('devolve 503 { status: "error", db: "down" } quando o banco falha', async () => {
    const queryRaw = vi.fn().mockRejectedValue(new Error('connection refused'));
    const error = await controllerWith(queryRaw)
      .check()
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ServiceUnavailableException);
    const exception = error as ServiceUnavailableException;
    expect(exception.getStatus()).toBe(503);
    expect(exception.getResponse()).toEqual({ status: 'error', db: 'down' });
  });

  it('devolve 503 em ~2 s quando o SELECT 1 pendura', async () => {
    vi.useFakeTimers();
    try {
      const never = () => new Promise<unknown>(() => undefined);
      const pending = controllerWith(never)
        .check()
        .catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(2_000);
      const error = await pending;

      expect(error).toBeInstanceOf(ServiceUnavailableException);
      expect((error as ServiceUnavailableException).getResponse()).toEqual({
        status: 'error',
        db: 'down',
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
