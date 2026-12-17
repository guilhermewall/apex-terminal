import { TokenGenerator } from '@/modules/identity/domain/user/application/cryptography/token-generator';

/** Tokens sequenciais: raw-1, raw-2, ... */
export class FakeTokenGenerator extends TokenGenerator {
  private counter = 0;

  random(): string {
    this.counter += 1;
    return `raw-${this.counter}`;
  }
}
