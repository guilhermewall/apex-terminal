import { z } from 'zod';

/** Placeholder do `.env.example`; o `pnpm setup` troca por um segredo aleatório. */
export const SECRET_PLACEHOLDER = '__GENERATE__';

export const LOCAL_DATABASE_URL = 'postgresql://apex:apex@localhost:5433/apex';

// Segredos não têm default seguro; no process.env só chega `undefined` quando a chave falta.
// `CHAVE=` vazia no .env equivale a chave ausente (default ou erro de "obrigatória").
const blankAsUnset = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema);

const notPlaceholder = (value: string) => !value.includes(SECRET_PLACEHOLDER);
const placeholderIssue = {
  error: `ainda é o placeholder ${SECRET_PLACEHOLDER} do .env.example.`,
  abort: true,
};

const required = { error: 'obrigatória e não foi definida.' };

/**
 * Cada chave carrega `.describe('<o que é> | <como obter>')`, lido por `formatEnvError`.
 * Política: valor com padrão seguro para rodar local ganha default; o resto derruba o boot.
 */
const envObject = z.object({
  NODE_ENV: blankAsUnset(
    z.enum(['development', 'test', 'production']).default('development'),
  ).describe('ambiente de execução | use development, test ou production'),
  PORT: blankAsUnset(z.coerce.number().int().min(1).max(65535).default(3333)).describe(
    'porta HTTP da API | informe um número entre 1 e 65535',
  ),
  DATABASE_URL: blankAsUnset(z.url({ error: 'não é uma URL válida.' }).optional()).describe(
    'URL do Postgres (padrão local: porta 5433 do docker compose; obrigatória em produção) | suba o banco com `pnpm db:up` ou copie a connection string do Neon',
  ),
  JWT_SECRET: blankAsUnset(
    z
      .string(required)
      .refine(notPlaceholder, placeholderIssue)
      .min(32, { error: 'deve ter no mínimo 32 caracteres.' }),
  ).describe(
    'segredo para assinar os access tokens (mín. 32 caracteres) | gere com `openssl rand -base64 48` ou rode `pnpm setup`',
  ),
  ACCESS_TOKEN_TTL_SECONDS: blankAsUnset(z.coerce.number().int().positive().default(900)).describe(
    'validade do access token, em segundos | informe um inteiro positivo',
  ),
  REFRESH_TOKEN_TTL_DAYS: blankAsUnset(z.coerce.number().int().positive().default(7)).describe(
    'validade do refresh token, em dias | informe um inteiro positivo',
  ),
  REFRESH_REUSE_GRACE_SECONDS: blankAsUnset(
    z.coerce.number().int().nonnegative().default(10),
  ).describe(
    'janela em que um refresh recém-rotacionado ainda é aceito, em segundos | informe um inteiro >= 0',
  ),
  WEB_URL: blankAsUnset(
    z.url({ error: 'não é uma URL válida.' }).default('http://localhost:3000'),
  ).describe('URL pública do front | informe a URL do Next.js, ex.: http://localhost:3000'),
  CORS_ORIGIN: blankAsUnset(z.url({ error: 'não é uma URL válida.' }).optional()).describe(
    'origem liberada no CORS (padrão: o valor de WEB_URL) | informe a URL do front',
  ),
  MAIL_PROVIDER: blankAsUnset(z.enum(['console', 'brevo']).default('console')).describe(
    'provedor de e-mail | use `console` (só loga) ou `brevo`',
  ),
  BREVO_API_KEY: blankAsUnset(z.string().min(1).optional()).describe(
    'chave da API da Brevo (obrigatória com MAIL_PROVIDER=brevo) | crie em app.brevo.com > SMTP & API',
  ),
  MAIL_FROM: blankAsUnset(
    z.email({ error: 'não é um e-mail válido.' }).default('nao-responda@apex.dev'),
  ).describe('remetente dos e-mails | informe um e-mail válido'),
  MAIL_FROM_NAME: blankAsUnset(z.string().min(1).default('Apex Terminal')).describe(
    'nome do remetente dos e-mails | informe o nome que aparece na caixa de entrada',
  ),
  REVALIDATE_SECRET: blankAsUnset(
    z
      .string(required)
      .refine(notPlaceholder, placeholderIssue)
      .min(16, { error: 'deve ter no mínimo 16 caracteres.' }),
  ).describe(
    'segredo compartilhado com o front para revalidar o cache (mín. 16 caracteres) | gere com `openssl rand -hex 16` ou rode `pnpm setup`',
  ),
  BFF_SHARED_SECRET: blankAsUnset(
    z
      .string(required)
      .refine(notPlaceholder, placeholderIssue)
      .min(32, { error: 'deve ter no mínimo 32 caracteres.' }),
  ).describe(
    'segredo que o BFF (Next.js) envia no header x-apex-bff-secret para a API confiar no IP do cliente no rate limit (mín. 32 caracteres) | gere com `openssl rand -base64 48` ou rode `pnpm setup`; use o mesmo valor no front',
  ),
  AUTH_RATE_LIMIT: blankAsUnset(z.coerce.number().int().positive().default(10)).describe(
    'requisições por janela, por IP, nas rotas de auth | informe um inteiro positivo',
  ),
  AUTH_RATE_TTL_SECONDS: blankAsUnset(z.coerce.number().int().positive().default(60)).describe(
    'duração da janela do rate limit, em segundos | informe um inteiro positivo',
  ),
  LOGIN_EMAIL_RATE_LIMIT: blankAsUnset(z.coerce.number().int().positive().default(5)).describe(
    'falhas de login por janela para o mesmo e-mail | informe um inteiro positivo',
  ),
  LOG_LEVEL: blankAsUnset(
    z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  ).describe('nível de log do pino | use fatal, error, warn, info, debug, trace ou silent'),
});

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/**
 * Regras entre campos, avaliadas sobre o input cru para que rodem mesmo quando
 * outro campo falhou (o Zod pula refinements do objeto se um campo é inválido).
 */
function crossFieldIssues(raw: Record<string, unknown>) {
  const value = (key: string) => (raw[key] === '' ? undefined : raw[key]);
  const issues: { path: string; message: string }[] = [];

  if (value('MAIL_PROVIDER') === 'brevo' && !value('BREVO_API_KEY')) {
    issues.push({ path: 'BREVO_API_KEY', message: 'obrigatória quando MAIL_PROVIDER=brevo.' });
  }

  if (value('NODE_ENV') === 'production') {
    const url = value('DATABASE_URL');
    if (!url) {
      issues.push({
        path: 'DATABASE_URL',
        message: 'obrigatória em produção (não há default fora do ambiente local).',
      });
    } else if (typeof url === 'string') {
      let host: string | undefined;
      try {
        host = new URL(url).hostname;
      } catch {
        // URL inválida já é reportada pelo próprio campo.
      }
      if (host && LOCAL_HOSTS.includes(host)) {
        issues.push({
          path: 'DATABASE_URL',
          message: 'aponta para localhost, o que não faz sentido em produção.',
        });
      }
    }
  }
  return issues;
}

export const envSchema = z.unknown().transform((raw, ctx) => {
  const input = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const parsed = envObject.safeParse(input);
  const cross = crossFieldIssues(input);
  const fieldIssues = parsed.success ? [] : parsed.error.issues;
  // Evita duplicar a mesma chave quando o campo já reportou o problema.
  const reported = new Set(fieldIssues.map((i) => i.path[0]));

  for (const issue of fieldIssues) {
    ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
  }
  for (const issue of cross) {
    if (!reported.has(issue.path)) {
      ctx.addIssue({ code: 'custom', path: [issue.path], message: issue.message });
    }
  }
  if (!parsed.success || cross.length > 0) return z.NEVER;

  const env = parsed.data;
  return {
    ...env,
    DATABASE_URL: env.DATABASE_URL ?? LOCAL_DATABASE_URL,
    CORS_ORIGIN: env.CORS_ORIGIN ?? env.WEB_URL,
  };
});

export type Env = z.output<typeof envSchema>;

/** Usado por `formatEnvError` para ler as descrições de cada chave. */
export const envShape = envObject.shape;
