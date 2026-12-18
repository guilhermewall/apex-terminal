import { Entity } from '@/core/entities/entity';
import type { UniqueEntityId } from '@/core/entities/unique-entity-id';

export interface RefreshTokenProps {
  userId: string;
  /** Só o hash é guardado; o token cru existe apenas na resposta ao cliente. */
  tokenHash: string;
  /** Todos os tokens descendentes de um mesmo login compartilham a família. */
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  rotatedAt: Date | null;
  replacedById: string | null;
  createdAt: Date;
}

export class RefreshToken extends Entity<RefreshTokenProps> {
  static create(
    input: { userId: string; tokenHash: string; familyId: string; expiresAt: Date },
    now: Date,
  ): RefreshToken {
    return new RefreshToken({
      ...input,
      revokedAt: null,
      rotatedAt: null,
      replacedById: null,
      createdAt: now,
    });
  }

  static restore(props: RefreshTokenProps, id?: UniqueEntityId): RefreshToken {
    return new RefreshToken(props, id);
  }

  /** Expira exatamente em `expiresAt`: nesse instante já não vale. */
  isExpired(now: Date): boolean {
    return this.props.expiresAt.getTime() <= now.getTime();
  }

  markRotated(now: Date, replacedById: string): void {
    this.props.rotatedAt = now;
    this.props.replacedById = replacedById;
  }

  revoke(now: Date): void {
    if (this.props.revokedAt === null) this.props.revokedAt = now;
  }

  get userId(): string {
    return this.props.userId;
  }
  get tokenHash(): string {
    return this.props.tokenHash;
  }
  get familyId(): string {
    return this.props.familyId;
  }
  get expiresAt(): Date {
    return this.props.expiresAt;
  }
  get revokedAt(): Date | null {
    return this.props.revokedAt;
  }
  get rotatedAt(): Date | null {
    return this.props.rotatedAt;
  }
  get replacedById(): string | null {
    return this.props.replacedById;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get isRevoked(): boolean {
    return this.props.revokedAt !== null;
  }
  get isRotated(): boolean {
    return this.props.rotatedAt !== null;
  }
}
