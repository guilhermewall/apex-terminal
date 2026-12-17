import { describe, expect, it } from 'vitest';
import { passengerInput } from '../src';

const base = { fullName: 'Maria Souza', email: 'maria@example.com' };
const CPF_MESSAGE = 'Informe o CPF completo (11 dígitos) ou o número do passaporte.';

describe('passengerInput', () => {
  it('aceita CPF válido pontuado e sem pontuação', () => {
    expect(passengerInput.safeParse({ ...base, document: '529.982.247-25' }).success).toBe(true);
    expect(passengerInput.safeParse({ ...base, document: '52998224725' }).success).toBe(true);
  });

  it('recusa CPF com dígito verificador errado', () => {
    const result = passengerInput.safeParse({ ...base, document: '529.982.247-26' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(CPF_MESSAGE);
      expect(result.error.issues[0]?.path).toEqual(['document']);
    }
  });

  it('recusa CPF com sequência repetida', () => {
    expect(passengerInput.safeParse({ ...base, document: '111.111.111-11' }).success).toBe(false);
  });

  it('aceita passaporte FX123456', () => {
    expect(passengerInput.safeParse({ ...base, document: 'FX123456' }).success).toBe(true);
  });

  it('valida a matrícula da aeronave quando informada', () => {
    const ok = { ...base, document: 'FX123456' };
    expect(passengerInput.safeParse({ ...ok, aircraftRegistration: 'PR-ABC' }).success).toBe(true);
    expect(passengerInput.safeParse({ ...ok, aircraftRegistration: 'XXXX' }).success).toBe(false);
  });
});
