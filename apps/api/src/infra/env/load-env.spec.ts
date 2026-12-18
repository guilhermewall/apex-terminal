import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadEnv } from './load-env';

afterEach(() => vi.restoreAllMocks());

describe('loadEnv', () => {
  it('devolve o Env parseado sem encerrar o processo quando válido', () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const env = loadEnv({
      JWT_SECRET: 'a'.repeat(40),
      REVALIDATE_SECRET: 'b'.repeat(20),
      BFF_SHARED_SECRET: 'c'.repeat(40),
    });
    expect(env.PORT).toBe(3333);
    expect(exit).not.toHaveBeenCalled();
  });

  it('escreve a mensagem formatada no stderr e sai com código 1 quando inválido', () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => {
      throw new Error('process.exit');
    }) as never);

    expect(() => loadEnv({ REVALIDATE_SECRET: 'b'.repeat(20) })).toThrow('process.exit');

    expect(exit).toHaveBeenCalledWith(1);
    const output = write.mock.calls.map((c) => String(c[0])).join('');
    expect(output).toContain('JWT_SECRET');
    expect(output).toContain('openssl rand -base64 48');
  });
});
