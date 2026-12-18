import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { TokenHasher } from '@/modules/identity/domain/user/application/cryptography/token-hasher';

@Injectable()
export class Sha256TokenHasher extends TokenHasher {
  hash(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }
}
