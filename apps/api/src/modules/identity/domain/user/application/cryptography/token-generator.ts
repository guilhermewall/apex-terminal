export abstract class TokenGenerator {
  /**
   * Token opaco para refresh: 48 bytes em base64url. Os bytes DEVEM vir de um CSPRNG
   * (crypto.randomBytes); nunca Math.random nem nada previsível.
   */
  abstract random(): string;
}
