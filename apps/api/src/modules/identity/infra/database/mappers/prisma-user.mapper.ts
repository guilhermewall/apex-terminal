import type { Prisma, User as PrismaUser } from '@prisma/client';
import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import { User } from '@/modules/identity/domain/user/enterprise/entities/user';

export class PrismaUserMapper {
  static toDomain(raw: PrismaUser): User {
    return User.restore(
      {
        name: raw.name,
        email: raw.email,
        passwordHash: raw.passwordHash,
        role: raw.role,
        googleId: raw.googleId,
        createdAt: new Date(raw.createdAt),
      },
      new UniqueEntityId(raw.id),
    );
  }

  static toPrisma(user: User): Prisma.UserUncheckedCreateInput {
    return {
      id: user.id.toString(),
      name: user.name,
      email: user.email,
      passwordHash: user.passwordHash,
      role: user.role,
      googleId: user.googleId,
      createdAt: user.createdAt,
    };
  }
}
