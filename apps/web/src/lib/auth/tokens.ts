import { Role } from '@apex/contracts';
import { errors, jwtVerify } from 'jose';
import { z } from 'zod';

// Sem `server-only` e sem `env`: o middleware (edge) reaproveita este módulo e passa o segredo.

export const ACCESS_COOKIE = 'apex_at';
export const REFRESH_COOKIE = 'apex_rt';

/** Mesmas claims fixas da API (apps/api/src/infra/http/auth/token-claims.ts). */
export const ACCESS_TOKEN_ISSUER = 'apex-api';
export const ACCESS_TOKEN_AUDIENCE = 'apex-api:access';

export function cookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure: process.env.NODE_ENV === 'production',
    maxAge: maxAgeSeconds,
  };
}

export type VerifiedAccessToken = { userId: string; role: Role; exp: number; name?: string };

const claimsSchema = z.object({
  sub: z.uuid(),
  role: Role,
  exp: z.number(),
  name: z.string().optional(),
});

/**
 * Verifica o access token: só HS256, issuer e audience da API, sem tolerância de relógio.
 * Qualquer falha (assinatura, aud, iss, expirado, claims) devolve `null`.
 */
export async function verifyAccessToken(
  token: string,
  secret: string,
): Promise<VerifiedAccessToken | null> {
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      algorithms: ['HS256'],
      clockTolerance: 0,
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
      requiredClaims: ['exp', 'sub'],
    });
    const parsed = claimsSchema.safeParse(payload);
    if (!parsed.success) return null;
    const { sub, role, exp, name } = parsed.data;
    return { userId: sub, role, exp, ...(name !== undefined && { name }) };
  } catch (error) {
    if (error instanceof errors.JOSEError) return null;
    throw error;
  }
}
