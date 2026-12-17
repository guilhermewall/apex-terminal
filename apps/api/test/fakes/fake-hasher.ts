import { HashComparer } from '@/modules/identity/domain/user/application/cryptography/hash-comparer';
import { Hasher } from '@/modules/identity/domain/user/application/cryptography/hasher';

/** hash = 'hashed:' + plain. Registra as comparações para testar o caminho anti-enumeração. */
export class FakeHasher extends Hasher {
  async hash(plain: string): Promise<string> {
    return `hashed:${plain}`;
  }
}

export class FakeHashComparer extends HashComparer {
  readonly calls: Array<{ plain: string; hash: string }> = [];

  async compare(plain: string, hash: string): Promise<boolean> {
    this.calls.push({ plain, hash });
    return hash === `hashed:${plain}`;
  }
}
