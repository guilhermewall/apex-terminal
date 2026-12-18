import { type Either, left, right } from '@/core/either';
import type { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';
import type { ResourcesRepository } from '../repositories/resources.repository';
import { ResourceNotFoundError } from './errors/resource-not-found.error';

export interface GetResourceInput {
  /** A página pública usa o slug; a API interna usa o id. */
  idOrSlug: string;
}

export type GetResourceOutput = Either<ResourceNotFoundError, { resource: Resource }>;

/** Consulta pública: sem actor. */
export class GetResourceUseCase {
  constructor(private readonly resources: ResourcesRepository) {}

  async execute(input: GetResourceInput): Promise<GetResourceOutput> {
    const resource =
      (await this.resources.findBySlug(input.idOrSlug)) ??
      (await this.resources.findById(input.idOrSlug));
    if (!resource) return left(new ResourceNotFoundError());
    return right({ resource });
  }
}
