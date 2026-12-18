import {
  type AccessTokenPayload,
  Encrypter,
} from '@/modules/identity/domain/user/application/cryptography/encrypter';

/** Devolve JSON do payload e do ttl para os testes lerem o que foi assinado. */
export class FakeEncrypter extends Encrypter {
  async sign(payload: AccessTokenPayload, expiresInSeconds: number): Promise<string> {
    return JSON.stringify({ payload, expiresInSeconds });
  }

  static decode(token: string): { payload: AccessTokenPayload; expiresInSeconds: number } {
    return JSON.parse(token);
  }
}
