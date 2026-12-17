import { randomUUID } from 'node:crypto';

export class UniqueEntityId {
  private readonly value: string;

  constructor(value?: string) {
    this.value = value ? value : randomUUID();
  }

  toString(): string {
    return this.value;
  }

  equals(other: UniqueEntityId): boolean {
    return other.toString() === this.value;
  }
}
