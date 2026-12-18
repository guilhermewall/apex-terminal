import type { Prisma, Resource as PrismaResource } from '@prisma/client';
import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';

export class PrismaResourceMapper {
  static toDomain(raw: PrismaResource): Resource {
    return Resource.restore(
      {
        slug: raw.slug,
        name: raw.name,
        type: raw.type,
        capacity: raw.capacity,
        capacityLabel: raw.capacityLabel,
        location: raw.location,
        description: raw.description,
        amenities: [...raw.amenities],
        coverImage: raw.coverImage,
        gallery: [...raw.gallery],
      },
      new UniqueEntityId(raw.id),
    );
  }

  static toPrisma(resource: Resource): Prisma.ResourceUncheckedCreateInput {
    return {
      id: resource.id.toString(),
      slug: resource.slug,
      name: resource.name,
      type: resource.type,
      capacity: resource.capacity,
      capacityLabel: resource.capacityLabel,
      location: resource.location,
      description: resource.description,
      amenities: resource.amenities,
      coverImage: resource.coverImage,
      gallery: resource.gallery,
    };
  }
}
