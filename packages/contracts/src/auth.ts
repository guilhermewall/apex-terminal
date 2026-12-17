import { z } from 'zod';
import { Role } from './enums';

export const loginBody = z.object({
  email: z.email({ error: 'Informe um e-mail válido.' }),
  password: z
    .string({ error: 'Informe a senha.' })
    .min(8, { error: 'A senha precisa ter ao menos 8 caracteres.' }),
});
export type LoginBody = z.infer<typeof loginBody>;

export const refreshBody = z.object({
  refreshToken: z.string({ error: 'Informe o refresh token.' }).min(1, {
    error: 'Informe o refresh token.',
  }),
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
