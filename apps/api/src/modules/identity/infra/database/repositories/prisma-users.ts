import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/infra/database/prisma.service';
import { isUuid } from '@/infra/database/uuid';
import { UsersRepository } from '@/modules/identity/domain/user/application/repositories/users.repository';
import type { User } from '@/modules/identity/domain/user/enterprise/entities/user';
import { PrismaUserMapper } from '../mappers/prisma-user.mapper';

@Injectable()
export class PrismaUsersRepository extends UsersRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  /** O domínio já normalizou (minúsculas, sem espaços); aqui só se consulta o valor recebido. */
  async findByEmail(email: string): Promise<User | null> {
    const raw = await this.prisma.client.user.findUnique({ where: { email } });
    return raw ? PrismaUserMapper.toDomain(raw) : null;
  }

  async findById(id: string): Promise<User | null> {
    if (!isUuid(id)) return null;
    const raw = await this.prisma.client.user.findUnique({ where: { id } });
    return raw ? PrismaUserMapper.toDomain(raw) : null;
  }
}
