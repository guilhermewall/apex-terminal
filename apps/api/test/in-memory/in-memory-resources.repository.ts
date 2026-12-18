import type { ResourceType } from '@apex/contracts';
import { ResourcesRepository } from '@/modules/slots/domain/slot/application/repositories/resources.repository';
import { compareResources } from '@/modules/slots/domain/slot/enterprise/services/compare-resources';
import type { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';

export class InMemoryResourcesRepository extends ResourcesRepository {
  items: Resource[] = [];

  async findById(id: string): Promise<Resource | null> {
    return this.items.find((r) => r.id.toString() === id) ?? null;
  }

  async findBySlug(slug: string): Promise<Resource | null> {
    return this.items.find((r) => r.slug === slug) ?? null;
  }

  async list(filter?: { type?: ResourceType }): Promise<Resource[]> {
    return this.items.filter((r) => !filter?.type || r.type === filter.type).sort(compareResources);
  }
}
