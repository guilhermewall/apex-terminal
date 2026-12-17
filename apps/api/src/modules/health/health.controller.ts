import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '@/infra/database/prisma.service';

// TODO(Tarefa 12): marcar com @Public() quando o JwtAuthGuard global existir (ainda não há decorator).
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check(): Promise<{ status: 'ok'; db: 'ok' }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({ status: 'error', db: 'down' });
    }
    return { status: 'ok', db: 'ok' };
  }
}
