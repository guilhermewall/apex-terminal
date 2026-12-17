import { TokenHasher } from '@/modules/identity/domain/user/application/cryptography/token-hasher';

/** Determinístico e legível ('sha:' + raw): o contrato é só "mesma entrada, mesmo hash, nunca o cru". */
export class FakeTokenHasher extends TokenHasher {
  hash(raw: string): string {
    return `sha:${raw}`;
  }
}
