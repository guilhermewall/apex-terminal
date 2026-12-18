import type { ResourceResponse } from '@apex/contracts';
import type { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';

export class ResourcePresenter {
  /** Catálogo público: exatamente as chaves de `resourceResponse`, nada de reserva ou passageiro. */
  static toHTTP(resource: Resource): ResourceResponse {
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
