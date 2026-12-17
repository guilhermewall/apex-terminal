import type { ResourceType } from '@apex/contracts';
import { Entity } from '../../../../../../core/entities/entity';
import type { UniqueEntityId } from '../../../../../../core/entities/unique-entity-id';

export interface ResourceProps {
  slug: string;
  name: string;
  type: ResourceType;
  capacity: number | null;
  capacityLabel: string | null;
  location: string;
  description: string;
  amenities: string[];
  coverImage: string;
  gallery: string[];
}

export class Resource extends Entity<ResourceProps> {
  /** Recursos vêm do seed/banco; não há criação pelo domínio neste plano. */
  static restore(props: ResourceProps, id?: UniqueEntityId): Resource {
    return new Resource(props, id);
  }

  get slug(): string {
    return this.props.slug;
  }
  get name(): string {
    return this.props.name;
  }
  get type(): ResourceType {
    return this.props.type;
  }
  get capacity(): number | null {
    return this.props.capacity;
  }
  get capacityLabel(): string | null {
    return this.props.capacityLabel;
  }
  get location(): string {
    return this.props.location;
  }
  get description(): string {
    return this.props.description;
  }
  get amenities(): string[] {
    return [...this.props.amenities];
  }
  get coverImage(): string {
    return this.props.coverImage;
  }
  get gallery(): string[] {
    return [...this.props.gallery];
  }
}
