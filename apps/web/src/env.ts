import 'server-only';
import { z } from 'zod';

/** Placeholder do `.env.example`; o `pnpm setup` troca por um segredo copiado do `apps/api/.env`. */
export const SECRET_PLACEHOLDER = '__GENERATE__';

// `CHAVE=` vazia no .env equivale a chave ausente (default ou erro de "obrigatória").
const blankAsUnset = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema);

const notPlaceholder = (value: string) => !value.includes(SECRET_PLACEHOLDER);
const placeholderIssue = {
  error: `ainda é o placeholder ${SECRET_PLACEHOLDER} do .env.example.`,
  abort: true,
};
const required = { error: 'obrigatória e não foi definida.' };
// `z.url` aceita "localhost:3000" (esquema "localhost:"); aqui só interessa http(s).
const httpUrl = z.url({
  protocol: /^https?$/,
  error: (issue) =>
    issue.input === undefined ? required.error : 'não é uma URL válida (use http:// ou https://).',
});

/**
 * Cada chave carrega `.describe('<o que é> | <como resolver>')`, lido por `formatWebEnvError`.
 * As regras dos segredos espelham as da API (apps/api/src/infra/env/env.schema.ts): o web precisa
 * dos MESMOS valores de JWT_SECRET, BFF_SHARED_SECRET e REVALIDATE_SECRET, então não pode aceitar menos.
 */
const envShape = {
  NODE_ENV: blankAsUnset(
    z.enum(['development', 'test', 'production']).default('development'),
  ).describe('ambiente de execução | use development, test ou production'),
  API_URL: blankAsUnset(httpUrl).describe(
    'URL da API que o servidor do Next chama | informe a URL da API, ex.: http://localhost:3333, ou rode `pnpm setup`',
  ),
  API_PUBLIC_URL: blankAsUnset(httpUrl.optional()).describe(
    'URL da API que o navegador usa para o tempo real (SSE, `GET /events/stream`); padrão: o valor de API_URL | deixe vazia quando o navegador alcança a API pela mesma URL do servidor; senão, informe a URL pública da API, ex.: https://api.exemplo.com',
  ),
  JWT_SECRET: blankAsUnset(
    z
      .string(required)
      .refine(notPlaceholder, placeholderIssue)
      .min(32, { error: 'deve ter no mínimo 32 caracteres.' }),
  ).describe(
    'segredo que verifica os access tokens no middleware (mín. 32 caracteres; igual ao JWT_SECRET da API) | rode `pnpm setup`, que copia o valor de apps/api/.env',
  ),
  BFF_SHARED_SECRET: blankAsUnset(
    z
      .string(required)
      .refine(notPlaceholder, placeholderIssue)
      .min(32, { error: 'deve ter no mínimo 32 caracteres.' }),
  ).describe(
    'segredo enviado no header x-apex-bff-secret para a API confiar no IP do cliente (mín. 32 caracteres; igual ao BFF_SHARED_SECRET da API) | rode `pnpm setup`, que copia o valor de apps/api/.env',
  ),
  REVALIDATE_SECRET: blankAsUnset(
    z
      .string(required)
      .refine(notPlaceholder, placeholderIssue)
      .min(16, { error: 'deve ter no mínimo 16 caracteres.' }),
  ).describe(
    'segredo que a API envia no header x-apex-revalidate-secret para invalidar o cache público (mín. 16 caracteres; igual ao REVALIDATE_SECRET da API) | rode `pnpm setup`, que copia o valor de apps/api/.env',
  ),
  WEB_URL: blankAsUnset(httpUrl).describe(
    'URL pública do web | informe a URL do Next.js, ex.: http://localhost:3000',
  ),
};

// API_PUBLIC_URL ausente vale a API_URL (no desenvolvimento, as duas são a mesma).
const envSchema = z
  .object(envShape)
  .transform((parsed) => ({ ...parsed, API_PUBLIC_URL: parsed.API_PUBLIC_URL ?? parsed.API_URL }));

export type WebEnv = z.output<typeof envSchema>;

const endWithPeriod = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

function describeKey(key: string): { what?: string; how?: string } {
  const description = (envShape as Record<string, { description?: string } | undefined>)[key]
    ?.description;
  if (!description) return {};
  const [what, how] = description.split(' | ');
  return { what, how };
}

/** Mensagem legível: TODAS as chaves com problema, o motivo e como resolver. */
export function formatWebEnvError(error: z.ZodError): string {
  const byKey = new Map<string, string[]>();
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? '(raiz)');
    byKey.set(key, [...(byKey.get(key) ?? []), endWithPeriod(issue.message)]);
  }

  const blocks = [...byKey.entries()].map(([key, reasons]) => {
    const { what, how } = describeKey(key);
    const lines = [`  • ${key}: ${reasons.join(' ')}`];
    if (what) lines.push(`    O que é: ${endWithPeriod(what)}`);
    if (how) lines.push(`    Como resolver: ${endWithPeriod(how)}`);
    return lines.join('\n');
  });

  return [
    '✖ Configuração inválida do web (apps/web/.env)',
    '',
    blocks.join('\n\n'),
    '',
    'Rode `pnpm setup` na raiz (cria o apps/web/.env a partir do .env.example) e veja a seção "Variáveis de ambiente" do README.',
    '',
  ].join('\n');
}

export type ParsedWebEnv = { ok: true; env: WebEnv } | { ok: false; message: string };

/** Valida o ambiente sem efeitos colaterais (testável): devolve o env ou a mensagem formatada. */
export function parseWebEnv(source: Record<string, string | undefined>): ParsedWebEnv {
  const result = envSchema.safeParse(source);
  if (!result.success) return { ok: false, message: formatWebEnvError(result.error) };
  return { ok: true, env: result.data };
}

function loadWebEnv(): WebEnv {
  const result = parseWebEnv(process.env);
  if (!result.ok) throw new Error(`\n${result.message}`);
  return result.env;
}

let cached: WebEnv | undefined;

/**
 * Ambiente validado do servidor. Lazy para que importar o módulo (testes, build) não leia o
 * process.env antes da hora; o `instrumentation.ts` o acessa no boot para falhar cedo.
 * Só pode ser usado no servidor: nada aqui tem prefixo NEXT_PUBLIC_ e nunca chega ao navegador.
 */
export const env: WebEnv = new Proxy({} as WebEnv, {
  get(_target, prop) {
    cached ??= loadWebEnv();
    return cached[prop as keyof WebEnv];
  },
  ownKeys() {
    cached ??= loadWebEnv();
    return Reflect.ownKeys(cached);
  },
  getOwnPropertyDescriptor(_target, prop) {
    cached ??= loadWebEnv();
    return Reflect.getOwnPropertyDescriptor(cached, prop);
  },
});
