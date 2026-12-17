export abstract class TokenGenerator {
  /** Token opaco para refresh: 48 bytes aleatórios em base64url. */
  abstract random(): string;
}
