import type { Role } from '@apex/contracts';

export interface SessionTokens {
  accessToken: string;
  /** Token cru: só existe aqui; o banco guarda apenas o hash. */
  refreshToken: string;
  user: { id: string; name: string; email: string; role: Role };
}

export interface SessionOptions {
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  refreshReuseGraceSeconds: number;
}
