import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/infra/database/prisma.service';
import { isUuid } from '@/infra/database/uuid';
import { RefreshTokensRepository } from '@/modules/identity/domain/user/application/repositories/refresh-tokens.repository';
import type { RefreshToken } from '@/modules/identity/domain/user/enterprise/entities/refresh-token';
import { PrismaRefreshTokenMapper } from '../mappers/prisma-refresh-token.mapper';

@Injectable()
export class PrismaRefreshTokensRepository extends RefreshTokensRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findByTokenHash(tokenHash: string): Promise<RefreshToken | null> {
    const raw = await this.prisma.client.refreshToken.findUnique({ where: { tokenHash } });
    return raw ? PrismaRefreshTokenMapper.toDomain(raw) : null;
  }

  async create(token: RefreshToken): Promise<void> {
    await this.prisma.client.refreshToken.create({
      data: PrismaRefreshTokenMapper.toPrisma(token),
    });
  }

  /**
   * Rotação atômica: um único UPDATE condicional. Só uma de duas requisições concorrentes com o
   * mesmo token vê `count === 1`; a outra recebe false e o use case trata como reuso.
   */
  async markRotated(id: string, replacedById: string, now: Date): Promise<boolean> {
    if (!isUuid(id)) return false;
    const { count } = await this.prisma.client.refreshToken.updateMany({
      where: { id, rotatedAt: null, revokedAt: null },
      data: { rotatedAt: now, replacedById },
    });
    return count === 1;
  }

  async revokeFamily(familyId: string, now: Date): Promise<void> {
    if (!isUuid(familyId)) return;
    await this.prisma.client.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: now },
    });
  }
}
