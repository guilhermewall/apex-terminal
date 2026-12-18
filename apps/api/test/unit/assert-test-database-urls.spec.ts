import { describe, expect, it } from 'vitest';
import { assertTestDatabaseUrls } from '../support/assert-test-database-urls';

const ok = {
  DATABASE_URL: 'postgresql://apex:apex@localhost:5433/apex_test',
  DIRECT_URL: 'postgresql://apex:apex@127.0.0.1:5433/apex_test?schema=public',
};

describe('assertTestDatabaseUrls', () => {
  it('aceita DATABASE_URL e DIRECT_URL apontando para apex_test local', () => {
    expect(() => assertTestDatabaseUrls(ok)).not.toThrow();
  });

  it('exige DIRECT_URL (o migrate deploy conecta por ela)', () => {
    expect(() => assertTestDatabaseUrls({ DATABASE_URL: ok.DATABASE_URL })).toThrow(/DIRECT_URL/);
  });

  it('exige DATABASE_URL', () => {
    expect(() => assertTestDatabaseUrls({ DIRECT_URL: ok.DIRECT_URL })).toThrow(/DATABASE_URL/);
  });

  it.each(['DATABASE_URL', 'DIRECT_URL'] as const)('recusa %s fora do apex_test', (key) => {
    const bad = { ...ok, [key]: 'postgresql://apex:apex@localhost:5433/apex' };
    expect(() => assertTestDatabaseUrls(bad)).toThrow(new RegExp(key));
  });

  it('recusa host remoto', () => {
    const bad = { ...ok, DIRECT_URL: 'postgresql://u:p@db.example.com:5432/apex_test' };
    expect(() => assertTestDatabaseUrls(bad)).toThrow(/DIRECT_URL/);
  });

  it('recusa URL inválida', () => {
    expect(() => assertTestDatabaseUrls({ ...ok, DATABASE_URL: 'nope' })).toThrow(/DATABASE_URL/);
  });
});
