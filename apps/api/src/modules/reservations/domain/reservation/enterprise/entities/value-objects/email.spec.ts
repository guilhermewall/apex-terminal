import { describe, expect, it } from 'vitest';
import { Email } from './email';

describe('Email', () => {
  it('normaliza com trim e minúsculas', () => {
    const result = Email.create('  Joao.Silva@Example.COM ');
    if (result.isLeft()) throw result.value;
    expect(result.value.value).toBe('joao.silva@example.com');
  });

  it('recusa e-mails inválidos', () => {
    for (const raw of ['', 'sem-arroba', 'a@', '@b.com', 'a b@c.com']) {
      expect(Email.create(raw).isLeft(), raw).toBe(true);
    }
  });

  it('o erro aponta o campo email', () => {
    const result = Email.create('x');
    if (result.isRight()) throw new Error('esperava erro');
    expect(result.value.fields?.[0]?.field).toBe('email');
  });
});
