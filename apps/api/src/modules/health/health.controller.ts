import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '@/infra/database/prisma.service';
import { Public } from '@/infra/http/auth/public.decorator';

/** Tempo máximo do SELECT 1: a sonda responde 503 em vez de pendurar com o banco travado. */
const DB_PROBE_TIMEOUT_MS = 2_000;

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check(): Promise<{ status: 'ok'; db: 'ok' }> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('health probe timed out')), DB_PROBE_TIMEOUT_MS);
    });
    try {
      await Promise.race([this.prisma.$queryRaw`SELECT 1`, timeout]);
    } catch {
      throw new ServiceUnavailableException({ status: 'error', db: 'down' });
    } finally {
      clearTimeout(timer);
    }
    return { status: 'ok', db: 'ok' };
  }
}
