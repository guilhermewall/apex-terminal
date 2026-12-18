import { z } from 'zod';

// Edge-safe: o `src/env.ts` importa `server-only` e valida o ambiente inteiro do servidor; o
// middleware roda no edge e só precisa destas três chaves, validadas aqui com as mesmas regras.

const secret = z
  .string({ error: 'obrigatória e não foi definida.' })
  .min(32, { error: 'deve ter no mínimo 32 caracteres.' });

const schema = z.object({
  API_URL: z.url({ protocol: /^https?$/, error: 'não é uma URL http(s) válida.' }),
  JWT_SECRET: secret,
  BFF_SHARED_SECRET: secret,
});

export type MiddlewareEnv = z.output<typeof schema>;

/** Valida as chaves do middleware. A mensagem cita as chaves e o motivo, nunca o valor. */
export function readMiddlewareEnv(source: Record<string, string | undefined>): MiddlewareEnv {
  const result = schema.safeParse({
    API_URL: source.API_URL || undefined,
    JWT_SECRET: source.JWT_SECRET || undefined,
    BFF_SHARED_SECRET: source.BFF_SHARED_SECRET || undefined,
  });
  if (result.success) return result.data;
  const lines = result.error.issues.map(
    (issue) => `  • ${String(issue.path[0])}: ${issue.message}`,
  );
  throw new Error(
    `✖ Configuração inválida do middleware (apps/web/.env)\n${lines.join('\n')}\nRode \`pnpm setup\` na raiz.`,
  );
}
