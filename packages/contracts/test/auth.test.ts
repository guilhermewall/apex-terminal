import { describe, expect, it } from 'vitest';
import { emailSchema, loginBody, refreshBody } from '../src';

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

describe('e-mail com no máximo 254 caracteres (RFC 5321)', () => {
  const at254 = `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(61)}`;
  const at255 = `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(62)}`;

  it('loginBody aceita 254 e recusa 255 com mensagem em pt-BR', () => {
    expect(at254).toHaveLength(254);
    const password = 'Senha@Certa1';
    expect(loginBody.safeParse({ email: at254, password }).success).toBe(true);
    const result = loginBody.safeParse({ email: at255, password });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).toContain(
      'O e-mail pode ter no máximo 254 caracteres.',
    );
  });

  it('o e-mail do passageiro segue o mesmo limite', () => {
    expect(emailSchema.safeParse(at254).success).toBe(true);
    expect(emailSchema.safeParse(at255).success).toBe(false);
  });
});

describe('refreshBody.refreshToken', () => {
  it('aceita até 256 caracteres e recusa 257 (limite antes de ir ao banco)', () => {
    expect(refreshBody.safeParse({ refreshToken: 'a'.repeat(256) }).success).toBe(true);
    const result = refreshBody.safeParse({ refreshToken: 'a'.repeat(257) });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('O refresh token é longo demais.');
  });
});
