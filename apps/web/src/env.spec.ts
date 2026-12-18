import { describe, expect, it } from 'vitest';
import { parseWebEnv } from './env';

const SECRET = 'a'.repeat(32);
const valid = {
  API_URL: 'http://localhost:3333',
  JWT_SECRET: SECRET,
  BFF_SHARED_SECRET: 'b'.repeat(32),
  REVALIDATE_SECRET: 'c'.repeat(16),
  WEB_URL: 'http://localhost:3000',
};

function failure(source: Record<string, string | undefined>) {
  const result = parseWebEnv(source);
  if (result.ok) throw new Error('esperava falha na validação do ambiente');
  return result.message;
}

describe('parseWebEnv', () => {
  it('devolve o ambiente tipado quando tudo é válido (NODE_ENV tem padrão)', () => {
    const result = parseWebEnv(valid);

    expect(result).toEqual({
      ok: true,
      env: { ...valid, NODE_ENV: 'development', API_PUBLIC_URL: valid.API_URL },
    });
  });

  it('API_PUBLIC_URL (a URL da API que o navegador usa no SSE) tem como padrão a API_URL', () => {
    expect(parseWebEnv({ ...valid, API_PUBLIC_URL: '' })).toMatchObject({
      ok: true,
      env: { API_PUBLIC_URL: 'http://localhost:3333' },
    });
    expect(parseWebEnv({ ...valid, API_PUBLIC_URL: 'https://api.apex.dev' })).toMatchObject({
      ok: true,
      env: { API_URL: 'http://localhost:3333', API_PUBLIC_URL: 'https://api.apex.dev' },
    });
  });

  it('acusa todas as chaves ausentes de uma vez, com o motivo', () => {
    const message = failure({});

    for (const key of [
      'API_URL',
      'JWT_SECRET',
      'BFF_SHARED_SECRET',
      'REVALIDATE_SECRET',
      'WEB_URL',
    ]) {
      expect(message).toContain(`• ${key}:`);
    }
    expect(message).toContain('obrigatória e não foi definida.');
    expect(message).toContain('Configuração inválida do web (apps/web/.env)');
  });

  it('trata chave vazia como ausente', () => {
    expect(failure({ ...valid, JWT_SECRET: '' })).toContain('• JWT_SECRET: obrigatória');
  });

  it.each(['JWT_SECRET', 'BFF_SHARED_SECRET'])('exige no mínimo 32 caracteres em %s', (key) => {
    const message = failure({ ...valid, [key]: 'curto' });

    expect(message).toContain(`• ${key}: deve ter no mínimo 32 caracteres.`);
  });

  it.each(['JWT_SECRET', 'BFF_SHARED_SECRET'])('recusa o placeholder __GENERATE__ em %s', (key) => {
    const message = failure({ ...valid, [key]: '__GENERATE__' });

    expect(message).toContain(`• ${key}: ainda é o placeholder __GENERATE__ do .env.example.`);
    expect(message).not.toContain('mínimo 32');
  });

  it('exige no mínimo 16 caracteres em REVALIDATE_SECRET (como a API)', () => {
    expect(failure({ ...valid, REVALIDATE_SECRET: 'curto' })).toContain(
      '• REVALIDATE_SECRET: deve ter no mínimo 16 caracteres.',
    );
    expect(parseWebEnv({ ...valid, REVALIDATE_SECRET: 'd'.repeat(16) }).ok).toBe(true);
  });

  it('recusa o placeholder __GENERATE__ em REVALIDATE_SECRET', () => {
    const message = failure({ ...valid, REVALIDATE_SECRET: '__GENERATE__' });

    expect(message).toContain(
      '• REVALIDATE_SECRET: ainda é o placeholder __GENERATE__ do .env.example.',
    );
    expect(message).toContain('O que é:');
    expect(message).toContain('Como resolver:');
  });

  it.each(['API_URL', 'API_PUBLIC_URL', 'WEB_URL'])('exige que %s seja uma URL', (key) => {
    expect(failure({ ...valid, [key]: 'localhost:3000' })).toContain(
      `• ${key}: não é uma URL válida (use http:// ou https://).`,
    );
  });

  it('lista todos os problemas juntos, com "O que é" e "Como resolver"', () => {
    const message = failure({ ...valid, API_URL: 'x', JWT_SECRET: 'curto', WEB_URL: undefined });

    expect(message).toContain('• API_URL:');
    expect(message).toContain('• JWT_SECRET:');
    expect(message).toContain('• WEB_URL:');
    expect(message).not.toContain('• BFF_SHARED_SECRET:');
    expect(message).toContain('O que é:');
    expect(message).toContain('Como resolver:');
    expect(message).toContain('pnpm setup');
  });

  it('aceita NODE_ENV production e recusa valor desconhecido', () => {
    expect(parseWebEnv({ ...valid, NODE_ENV: 'production' })).toMatchObject({
      ok: true,
      env: { NODE_ENV: 'production' },
    });
    expect(failure({ ...valid, NODE_ENV: 'staging' })).toContain('• NODE_ENV:');
  });
});
