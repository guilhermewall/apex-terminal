import { Injectable } from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import { HashComparer } from '@/modules/identity/domain/user/application/cryptography/hash-comparer';
import { Hasher } from '@/modules/identity/domain/user/application/cryptography/hasher';

/**
 * Custo 10, o mesmo do DUMMY_PASSWORD_HASH do login: o tempo de comparar contra um e-mail
 * inexistente tem de ser igual ao de um e-mail real. bcryptjs (JS puro) em vez do `bcrypt`
 * nativo: sem build de binário (allowBuilds, node-gyp), igual em macOS, CI e Render, e o custo
 * extra (dezenas de ms por login) não importa neste volume.
 */
export const BCRYPT_COST = 10;

@Injectable()
export class BcryptHasher extends Hasher implements HashComparer {
  hash(plain: string): Promise<string> {
    return hash(plain, BCRYPT_COST);
  }

  compare(plain: string, hashed: string): Promise<boolean> {
    return compare(plain, hashed);
  }
}
