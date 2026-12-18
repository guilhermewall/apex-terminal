import { describe, expect, it } from 'vitest';
import { loginBody } from '../src';

const parse = (password: string) => loginBody.safeParse({ email: 'a@b.co', password });

describe('loginBody.password', () => {
  it('aceita até 72 bytes (limite do bcrypt)', () => {
    expect(parse('a'.repeat(72)).success).toBe(true);
  });

  it('recusa 73 bytes ASCII com mensagem em pt-BR', () => {
    const result = parse('a'.repeat(73));
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('A senha deve ter no máximo 72 bytes.');
  });

  it('conta bytes UTF-8, não caracteres: 37 "é" são 74 bytes', () => {
    expect(parse('é'.repeat(36)).success).toBe(true);
    expect(parse('é'.repeat(37)).success).toBe(false);
    expect(parse('😀'.repeat(19)).success).toBe(false);
  });

  it('mantém o mínimo de 8 caracteres', () => {
    expect(parse('curta').success).toBe(false);
  });
});
