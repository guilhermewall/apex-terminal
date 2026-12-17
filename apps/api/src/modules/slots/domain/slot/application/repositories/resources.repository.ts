import type { ResourceType } from '@apex/contracts';
import type { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';

export abstract class ResourcesRepository {
  abstract findById(id: string): Promise<Resource | null>;
  abstract findBySlug(slug: string): Promise<Resource | null>;
  abstract list(filter?: { type?: ResourceType }): Promise<Resource[]>;
}
