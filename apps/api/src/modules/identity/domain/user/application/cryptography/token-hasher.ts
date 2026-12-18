export abstract class TokenHasher {
  /** Hash determinístico (sha256 hex): permite buscar o token pelo hash. */
  abstract hash(raw: string): string;
}
