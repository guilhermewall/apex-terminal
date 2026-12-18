import { Injectable } from '@nestjs/common';
import type { ResourceType } from '@apex/contracts';
import { PrismaService } from '@/infra/database/prisma.service';
import { isUuid } from '@/infra/database/uuid';
import { ResourcesRepository } from '@/modules/slots/domain/slot/application/repositories/resources.repository';
import type { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';
import { compareResources } from '@/modules/slots/domain/slot/enterprise/services/compare-resources';
import { PrismaResourceMapper } from '../mappers/prisma-resource.mapper';

@Injectable()
export class PrismaResourcesRepository extends ResourcesRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findById(id: string): Promise<Resource | null> {
    if (!isUuid(id)) return null;
    const raw = await this.prisma.client.resource.findUnique({ where: { id } });
    return raw ? PrismaResourceMapper.toDomain(raw) : null;
  }

  async findBySlug(slug: string): Promise<Resource | null> {
    const raw = await this.prisma.client.resource.findUnique({ where: { slug } });
    return raw ? PrismaResourceMapper.toDomain(raw) : null;
  }

  /** Tipo e depois nome em pt-BR (ver `compareResources`); ordena em memória, o catálogo é pequeno. */
  async list(filter?: { type?: ResourceType }): Promise<Resource[]> {
    const rows = await this.prisma.client.resource.findMany({
      where: filter?.type ? { type: filter.type } : undefined,
    });
    return rows.map(PrismaResourceMapper.toDomain).sort(compareResources);
  }
}
