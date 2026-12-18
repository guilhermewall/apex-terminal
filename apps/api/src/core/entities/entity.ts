import { UniqueEntityId } from './unique-entity-id';

export abstract class Entity<P> {
  protected props: P;
  readonly id: UniqueEntityId;

  protected constructor(props: P, id?: UniqueEntityId) {
    this.props = props;
    this.id = id ?? new UniqueEntityId();
  }

  equals(other: Entity<unknown>): boolean {
    return other === this || other.id.equals(this.id);
  }
}
