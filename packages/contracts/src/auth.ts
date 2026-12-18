import { z } from 'zod';
import { Role } from './enums';
import { emailSchema } from './passenger';

/** Tamanho em bytes UTF-8 (o pacote não depende de TextEncoder/Buffer, que variam por runtime). */
function utf8ByteLength(value: string): number {
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0) as number;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export const loginBody = z.object({
  email: emailSchema,
  password: z
    .string({ error: 'Informe a senha.' })
    .min(8, { error: 'A senha precisa ter ao menos 8 caracteres.' })
    // O bcrypt ignora tudo depois do byte 72: recusamos em vez de truncar em silêncio.
    .refine((value) => utf8ByteLength(value) <= 72, {
      error: 'A senha deve ter no máximo 72 bytes.',
    }),
});
export type LoginBody = z.infer<typeof loginBody>;

export const refreshBody = z.object({
  refreshToken: z
    .string({ error: 'Informe o refresh token.' })
    .min(1, { error: 'Informe o refresh token.' })
    .max(256, { error: 'O refresh token é longo demais.' }),
});
export type RefreshBody = z.infer<typeof refreshBody>;

export const userSummary = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: Role,
});
export type UserSummary = z.infer<typeof userSummary>;

export const authTokensResponse = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  user: userSummary,
});
export type AuthTokensResponse = z.infer<typeof authTokensResponse>;

export const meResponse = userSummary;
export type MeResponse = z.infer<typeof meResponse>;
