import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { TokenGenerator } from '@/modules/identity/domain/user/application/cryptography/token-generator';

/** Refresh token opaco: 48 bytes de CSPRNG em base64url (64 caracteres). */
@Injectable()
export class CryptoTokenGenerator extends TokenGenerator {
  random(): string {
    return randomBytes(48).toString('base64url');
  }
}
