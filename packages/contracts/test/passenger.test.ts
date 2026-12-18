import { describe, expect, it } from 'vitest';
import { parseDocument, passengerInput } from '../src';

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

describe('parseDocument', () => {
  it.each([
    ['529.982.247-25', 'CPF', '52998224725'],
    ['  52998224725 ', 'CPF', '52998224725'],
    ['123456789', 'PASSPORT', '123456789'],
    ['123456', 'PASSPORT', '123456'],
    [' fx123456 ', 'PASSPORT', 'FX123456'],
  ])('classifica e normaliza %j', (raw, kind, value) => {
    expect(parseDocument(raw)).toEqual({ kind, value });
  });

  it.each(['52998224726', '11111111111', '12345', '1234567890', 'AB-12345', '123.456', '', '   '])(
    'recusa %j',
    (raw) => {
      expect(parseDocument(raw)).toBeNull();
    },
  );

  it('é a mesma regra usada por passengerInput', () => {
    for (const raw of ['529.982.247-25', '123456789', 'fx123456', '52998224726', '12345', 'a b']) {
      expect(passengerInput.shape.document.safeParse(raw).success).toBe(
        parseDocument(raw) !== null,
      );
    }
  });
});
