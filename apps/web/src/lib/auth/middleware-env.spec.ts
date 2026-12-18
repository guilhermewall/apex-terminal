import { describe, expect, it } from 'vitest';
import { readMiddlewareEnv } from './middleware-env';

const ok = {
  API_URL: 'http://localhost:3333',
  JWT_SECRET: 'j'.repeat(32),
  BFF_SHARED_SECRET: 'b'.repeat(32),
};

describe('readMiddlewareEnv', () => {
  it('lê as três chaves que o middleware usa', () => {
    expect(readMiddlewareEnv(ok)).toEqual(ok);
  });

  it('lança uma mensagem que lista todas as chaves ruins, sem o valor dos segredos', () => {
    const run = () => readMiddlewareEnv({ API_URL: 'nope', JWT_SECRET: 'short' });
    expect(run).toThrow(/API_URL/);
    expect(run).toThrow(/JWT_SECRET/);
    expect(run).toThrow(/BFF_SHARED_SECRET/);
    expect(run).not.toThrow(/short/);
  });
});
