import { type Either, left, right } from '@/core/either';
import { Entity } from '@/core/entities/entity';
import type { UniqueEntityId } from '@/core/entities/unique-entity-id';
import { InvalidPassengerNameError } from './errors/invalid-passenger-name.error';
import type { Document } from './value-objects/document';
import type { Email } from './value-objects/email';

export interface PassengerProps {
  fullName: string;
  document: Document;
  email: Email;
  aircraftRegistration: string | null;
}

export class Passenger extends Entity<PassengerProps> {
  /**
   * Normaliza nome (trim, não pode ficar vazio) e matrícula (maiúsculas; em branco vira null).
   * Documento e e-mail já chegam normalizados pelos VOs.
   */
  static create(
    props: PassengerProps,
    id?: UniqueEntityId,
  ): Either<InvalidPassengerNameError, Passenger> {
    const fullName = props.fullName.trim();
    if (fullName.length === 0) return left(new InvalidPassengerNameError());
    const registration = props.aircraftRegistration?.trim().toUpperCase() || null;
    return right(new Passenger({ ...props, fullName, aircraftRegistration: registration }, id));
  }

  /** Reidratação a partir da persistência: não normaliza nem valida de novo. */
  static restore(props: PassengerProps, id?: UniqueEntityId): Passenger {
    return new Passenger(props, id);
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
