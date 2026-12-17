import { UniqueEntityId } from '../../src/core/entities/unique-entity-id';
import {
  Resource,
  type ResourceProps,
} from '../../src/modules/slots/domain/slot/enterprise/entities/resource';

export function makeResource(override: Partial<ResourceProps> = {}, id?: UniqueEntityId): Resource {
  return Resource.restore(
    {
      slug: 'hangar-3',
      name: 'Hangar 3',
      type: 'HANGAR',
      capacity: null,
      capacityLabel: null,
      location: 'Pátio Norte',
      description: 'Hangar para aeronaves de médio porte.',
      amenities: [],
      coverImage: '/images/hangar-3.jpg',
      gallery: [],
      ...override,
    },
    id,
  );
}
