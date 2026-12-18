import type { ResourceType } from '@apex/contracts';
import { type Either, right } from '@/core/either';
import type { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';
import type { ResourcesRepository } from '../repositories/resources.repository';

export interface ListResourcesInput {
  type?: ResourceType;
}

export type ListResourcesOutput = Either<never, { resources: Resource[] }>;

/** Consulta pública (catálogo): sem actor. */
export class ListResourcesUseCase {
  constructor(private readonly resources: ResourcesRepository) {}

  async execute(input: ListResourcesInput): Promise<ListResourcesOutput> {
    const found = await this.resources.list(input.type ? { type: input.type } : undefined);
    const sorted = [...found].sort(
      (a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name, 'pt-BR'),
    );
    return right({ resources: sorted });
  }
}
