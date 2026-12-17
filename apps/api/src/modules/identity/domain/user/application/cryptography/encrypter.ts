import type { Role } from '@apex/contracts';

export interface AccessTokenPayload {
  sub: string;
  role: Role;
  name: string;
}

export abstract class Encrypter {
  abstract sign(payload: AccessTokenPayload, expiresInSeconds: number): Promise<string>;
}
