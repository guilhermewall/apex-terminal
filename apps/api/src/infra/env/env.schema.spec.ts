import { describe, expect, it } from 'vitest';
import { formatEnvError } from './format-env-error';
import { envSchema } from './env.schema';

const base = {
  JWT_SECRET: 'a'.repeat(40),
  REVALIDATE_SECRET: 'b'.repeat(20),
  BFF_SHARED_SECRET: 'c'.repeat(40),
};

const prod = {
  ...base,
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://u:p@db.example.com:5432/apex',
};

function failure(input: Record<string, string>) {
  const result = envSchema.safeParse(input);
  if (result.success) throw new Error('esperava falha de validação');
  return result.error;
}

describe('envSchema', () => {
  it('exige BREVO_API_KEY quando MAIL_PROVIDER=brevo', () => {
    const error = failure({ ...base, MAIL_PROVIDER: 'brevo' });
    expect(error.issues.some((i) => i.path[0] === 'BREVO_API_KEY')).toBe(true);
    expect(
      envSchema.safeParse({ ...base, MAIL_PROVIDER: 'brevo', BREVO_API_KEY: 'k' }).success,
    ).toBe(true);
  });

  it('aplica defaults', () => {
    const env = envSchema.parse(base);
    expect(env.PORT).toBe(3333);
    expect(env.ACCESS_TOKEN_TTL_SECONDS).toBe(900);
    expect(env.REFRESH_TOKEN_TTL_DAYS).toBe(7);
    expect(env.CORS_ORIGIN).toBe(env.WEB_URL);
    expect(env.DATABASE_URL).toBe('postgresql://apex:apex@localhost:5433/apex');
    expect(env.NODE_ENV).toBe('development');
    expect(env.MAIL_PROVIDER).toBe('console');
    expect(env.MAIL_FROM_NAME).toBe('Apex Terminal');
  });

  it('trata chave vazia como ausente', () => {
    const env = envSchema.parse({ ...base, BREVO_API_KEY: '', PORT: '', CORS_ORIGIN: '' });
    expect(env.BREVO_API_KEY).toBeUndefined();
    expect(envSchema.parse({ ...base, MAIL_FROM_NAME: '' }).MAIL_FROM_NAME).toBe('Apex Terminal');
    expect(env.PORT).toBe(3333);
    expect(env.CORS_ORIGIN).toBe(env.WEB_URL);
  });

  it('exige DATABASE_URL em produção', () => {
    const { DATABASE_URL: _omit, ...withoutDb } = prod;
    const error = failure(withoutDb);
    expect(error.issues.some((i) => i.path[0] === 'DATABASE_URL')).toBe(true);
    expect(envSchema.safeParse(prod).success).toBe(true);
  });

  it('recusa DATABASE_URL apontando para localhost em produção', () => {
    const error = failure({ ...prod, DATABASE_URL: 'postgresql://apex:apex@localhost:5433/apex' });
    expect(error.issues.some((i) => i.path[0] === 'DATABASE_URL')).toBe(true);
  });

  it('recusa segredo de exemplo em produção', () => {
    const placeholder = '__GENERATE__'.repeat(3);
    const error = failure({
      ...prod,
      JWT_SECRET: placeholder,
      REVALIDATE_SECRET: placeholder,
      BFF_SHARED_SECRET: placeholder,
    });
    const paths = error.issues.map((i) => i.path[0]);
    expect(paths).toContain('JWT_SECRET');
    expect(paths).toContain('REVALIDATE_SECRET');
    expect(paths).toContain('BFF_SHARED_SECRET');
  });

  it('recusa o placeholder também fora de produção', () => {
    const error = failure({ ...base, JWT_SECRET: '__GENERATE__'.repeat(3) });
    expect(error.issues.some((i) => i.path[0] === 'JWT_SECRET')).toBe(true);
  });
});

describe('envSchema reporta todas as chaves de uma vez', () => {
  it('campo inválido não esconde a regra cruzada do Brevo', () => {
    const out = formatEnvError(
      failure({
        REVALIDATE_SECRET: base.REVALIDATE_SECRET,
        BFF_SHARED_SECRET: base.BFF_SHARED_SECRET,
        MAIL_PROVIDER: 'brevo',
      }),
      envSchema,
    );
    expect(out).toContain('JWT_SECRET');
    expect(out).toContain('BREVO_API_KEY');
  });

  it('produção sem JWT_SECRET e com DATABASE_URL local reporta as duas', () => {
    const out = formatEnvError(
      failure({
        NODE_ENV: 'production',
        REVALIDATE_SECRET: base.REVALIDATE_SECRET,
        BFF_SHARED_SECRET: base.BFF_SHARED_SECRET,
        DATABASE_URL: 'postgresql://apex:apex@localhost:5433/apex',
      }),
      envSchema,
    );
    expect(out).toContain('JWT_SECRET');
    expect(out).toContain('DATABASE_URL');
    expect(out).toContain('localhost');
  });
});

describe('formatEnvError', () => {
  it('nomeia a chave, o motivo e a dica', () => {
    const error = failure({
      REVALIDATE_SECRET: base.REVALIDATE_SECRET,
      BFF_SHARED_SECRET: base.BFF_SHARED_SECRET,
    });
    const out = formatEnvError(error, envSchema);
    expect(out).toContain('Configuração inválida da API');
    expect(out).toContain('JWT_SECRET');
    expect(out).toContain('obrigatória');
    expect(out).toContain('openssl rand -base64 48');
    expect(out).toContain('pnpm setup');
  });

  it('lista todas as chaves com problema de uma vez', () => {
    const out = formatEnvError(failure({}), envSchema);
    expect(out).toContain('JWT_SECRET');
    expect(out).toContain('REVALIDATE_SECRET');
    expect(out).toContain('openssl rand -hex 16');
  });
});

describe('envSchema: BFF_SHARED_SECRET e limites de rate limit', () => {
  it('exige BFF_SHARED_SECRET com no mínimo 32 caracteres', () => {
    const { BFF_SHARED_SECRET: _omit, ...without } = base;
    expect(failure(without).issues.some((i) => i.path[0] === 'BFF_SHARED_SECRET')).toBe(true);
    expect(failure({ ...base, BFF_SHARED_SECRET: 'curto' }).issues.map((i) => i.path[0])).toContain(
      'BFF_SHARED_SECRET',
    );
  });

  it('explica a chave em pt-BR', () => {
    const out = formatEnvError(
      failure({ JWT_SECRET: base.JWT_SECRET, REVALIDATE_SECRET: base.REVALIDATE_SECRET }),
      envSchema,
    );
    expect(out).toContain('BFF_SHARED_SECRET');
    expect(out).toContain('O que é:');
  });

  it('limites têm default: 10/min por IP, 60s, 5/min por e-mail', () => {
    const env = envSchema.parse(base);
    expect(env.AUTH_RATE_LIMIT).toBe(10);
    expect(env.AUTH_RATE_TTL_SECONDS).toBe(60);
    expect(env.LOGIN_EMAIL_RATE_LIMIT).toBe(5);
  });

  it('aceita override e recusa valores não positivos', () => {
    expect(envSchema.parse({ ...base, AUTH_RATE_LIMIT: '3' }).AUTH_RATE_LIMIT).toBe(3);
    expect(
      failure({ ...base, LOGIN_EMAIL_RATE_LIMIT: '0' }).issues.map((i) => i.path[0]),
    ).toContain('LOGIN_EMAIL_RATE_LIMIT');
  });
});
