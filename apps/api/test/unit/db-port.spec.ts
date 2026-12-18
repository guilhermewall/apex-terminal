import { describe, expect, it } from 'vitest';
import { parseDotenvValue, resolveDbPort, withDbPort } from '../support/db-port';

describe('resolveDbPort', () => {
  it('usa 5433 quando nada define a porta', () => {
    expect(resolveDbPort({}, undefined)).toBe(5433);
  });

  it('lê APEX_DB_PORT do .env da raiz', () => {
    expect(resolveDbPort({}, '# x\nAPEX_DB_PORT=5434\n')).toBe(5434);
  });

  it('a variável de ambiente do processo vence o .env da raiz', () => {
    expect(resolveDbPort({ APEX_DB_PORT: '5435' }, 'APEX_DB_PORT=5434')).toBe(5435);
  });

  it('recusa porta inválida com mensagem clara', () => {
    expect(() => resolveDbPort({ APEX_DB_PORT: 'abc' }, undefined)).toThrow(/APEX_DB_PORT/);
    expect(() => resolveDbPort({ APEX_DB_PORT: '70000' }, undefined)).toThrow(/APEX_DB_PORT/);
    expect(() => resolveDbPort({}, 'APEX_DB_PORT=0')).toThrow(/APEX_DB_PORT/);
  });

  it('trata valor vazio como ausente', () => {
    expect(resolveDbPort({ APEX_DB_PORT: '' }, 'APEX_DB_PORT=')).toBe(5433);
  });
});

describe('parseDotenvValue', () => {
  it('ignora comentários e aspas', () => {
    expect(parseDotenvValue('# APEX_DB_PORT=1\nAPEX_DB_PORT="5434"', 'APEX_DB_PORT')).toBe('5434');
    expect(parseDotenvValue('OUTRA=1', 'APEX_DB_PORT')).toBeUndefined();
  });
});

describe('withDbPort', () => {
  const env = {
    DATABASE_URL: 'postgresql://apex:apex@localhost:5433/apex_test',
    DIRECT_URL: 'postgresql://apex:apex@127.0.0.1:5433/apex_test?schema=public',
    JWT_SECRET: 'x',
  };

  it('reescreve a porta das duas URLs e preserva o resto', () => {
    expect(withDbPort(env, 5434)).toEqual({
      DATABASE_URL: 'postgresql://apex:apex@localhost:5434/apex_test',
      DIRECT_URL: 'postgresql://apex:apex@127.0.0.1:5434/apex_test?schema=public',
      JWT_SECRET: 'x',
    });
  });

  it('não muta a entrada e lança se uma URL falta ou é inválida', () => {
    withDbPort(env, 5434);
    expect(env.DATABASE_URL).toContain(':5433');
    expect(() => withDbPort({ DATABASE_URL: env.DATABASE_URL }, 5434)).toThrow(/DIRECT_URL/);
    expect(() => withDbPort({ ...env, DIRECT_URL: 'nope' }, 5434)).toThrow(/DIRECT_URL/);
  });
});
