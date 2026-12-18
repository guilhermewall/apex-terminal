import { UsersRepository } from '@/modules/identity/domain/user/application/repositories/users.repository';
import { User } from '@/modules/identity/domain/user/enterprise/entities/user';

function copyOf(user: User): User {
  return User.restore(
    {
      name: user.name,
      email: user.email,
      passwordHash: user.passwordHash,
      role: user.role,
      googleId: user.googleId,
      createdAt: new Date(user.createdAt),
    },
    user.id,
  );
}

export class InMemoryUsersRepository extends UsersRepository {
  items: User[] = [];

  async findByEmail(email: string): Promise<User | null> {
    const found = this.items.find((u) => u.email === email);
    return found ? copyOf(found) : null;
  }

  async findById(id: string): Promise<User | null> {
    const found = this.items.find((u) => u.id.toString() === id);
    return found ? copyOf(found) : null;
  }
}
