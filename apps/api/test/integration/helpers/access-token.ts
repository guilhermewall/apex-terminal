import type { INestApplication } from '@nestjs/common';
import type { User } from '@prisma/client';
import { Encrypter } from '@/modules/identity/domain/user/application/cryptography/encrypter';

/**
 * Access token assinado pelo JoseEncrypter real (HS256 com iss/aud), sem passar pelo login:
 * mantém os testes de rota longe do rate limit de /auth/login.
 */
export function accessTokenFor(app: INestApplication, user: Pick<User, 'id' | 'role' | 'name'>) {
  return app
    .get(Encrypter, { strict: false })
    .sign({ sub: user.id, role: user.role, name: user.name }, 900);
}
