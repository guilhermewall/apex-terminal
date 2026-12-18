import { describe, expect, it } from 'vitest';
import { DUMMY_PASSWORD_HASH } from '@/modules/identity/domain/user/application/use-cases/authenticate-user.use-case';
import { BcryptHasher } from './bcrypt-hasher';
import { CryptoTokenGenerator } from './crypto-token-generator';
import { Sha256TokenHasher } from './sha256-token-hasher';

describe('BcryptHasher', () => {
  const hasher = new BcryptHasher();

  it('gera hash com custo 10 (o mesmo do DUMMY_PASSWORD_HASH, para o login ter tempo constante)', async () => {
    const hash = await hasher.hash('Apex@2026!');
    expect(hash).toMatch(/^\$2[ab]\$10\$/);
    expect(DUMMY_PASSWORD_HASH).toMatch(/^\$2[ab]\$10\$/);
  });

  it('compare confere a senha certa e recusa a errada', async () => {
    const hash = await hasher.hash('Apex@2026!');
    await expect(hasher.compare('Apex@2026!', hash)).resolves.toBe(true);
    await expect(hasher.compare('outra', hash)).resolves.toBe(false);
  });

  it('compare contra o DUMMY_PASSWORD_HASH devolve false sem lançar', async () => {
    await expect(hasher.compare('Apex@2026!', DUMMY_PASSWORD_HASH)).resolves.toBe(false);
    await expect(hasher.compare('', DUMMY_PASSWORD_HASH)).resolves.toBe(false);
  });
});

describe('CryptoTokenGenerator', () => {
  const generator = new CryptoTokenGenerator();

  it('gera 48 bytes em base64url (64 caracteres, sem padding)', () => {
    const token = generator.random();
    expect(token).toMatch(/^[A-Za-z0-9_-]{64}$/);
    expect(Buffer.from(token, 'base64url')).toHaveLength(48);
  });

  it('não repete', () => {
    const tokens = new Set(Array.from({ length: 200 }, () => generator.random()));
    expect(tokens.size).toBe(200);
  });
});

describe('Sha256TokenHasher', () => {
  const hasher = new Sha256TokenHasher();

  it('é sha256 hex determinístico', () => {
    expect(hasher.hash('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(hasher.hash('abc')).toBe(hasher.hash('abc'));
    expect(hasher.hash('abd')).not.toBe(hasher.hash('abc'));
  });
});
