import { Entity } from '@/core/entities/entity';
import type { UniqueEntityId } from '@/core/entities/unique-entity-id';
import type { Document } from './value-objects/document';
import type { Email } from './value-objects/email';

export interface PassengerProps {
  fullName: string;
  document: Document;
  email: Email;
  aircraftRegistration: string | null;
}

export class Passenger extends Entity<PassengerProps> {
  /** Normaliza nome (trim) e matrícula (maiúsculas); documento e e-mail já chegam normalizados pelos VOs. */
  static create(props: PassengerProps, id?: UniqueEntityId): Passenger {
    return new Passenger(
      {
        ...props,
        fullName: props.fullName.trim(),
        aircraftRegistration: props.aircraftRegistration?.trim().toUpperCase() ?? null,
      },
      id,
    );
  }

  get fullName(): string {
    return this.props.fullName;
  }
  get document(): Document {
    return this.props.document;
  }
  get email(): Email {
    return this.props.email;
  }
  get aircraftRegistration(): string | null {
    return this.props.aircraftRegistration;
  }
}
