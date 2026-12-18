import { passengerInput } from '@apex/contracts';
import { describe, expect, it } from 'vitest';
import { Document } from './document';

const ok = (raw: string): Document => {
  const result = Document.create(raw);
  if (result.isLeft()) throw result.value;
  return result.value;
};

describe('Document', () => {
  it('aceita CPF puro e o mascara', () => {
    const doc = ok('52998224725');
    expect(doc.kind).toBe('CPF');
    expect(doc.value).toBe('52998224725');
    expect(doc.masked()).toBe('***.982.247-**');
  });

  it('formatted() devolve o CPF com pontuação e o passaporte como está', () => {
    expect(ok('52998224725').formatted()).toBe('529.982.247-25');
    expect(ok('fx123456').formatted()).toBe('FX123456');
  });

  it('normaliza CPF com pontuação e espaços para 11 dígitos', () => {
    const doc = ok('  529.982.247-25 ');
    expect(doc.value).toBe('52998224725');
    expect(doc.masked()).toBe('***.982.247-**');
  });

  it('aceita passaporte, normaliza para maiúsculas e mascara', () => {
    const doc = ok(' fx123456 ');
    expect(doc.kind).toBe('PASSPORT');
    expect(doc.value).toBe('FX123456');
    expect(doc.masked()).toBe('*****456');
  });

  it('mascara passaportes de 6 e 9 caracteres mantendo 3 visíveis', () => {
    expect(ok('AB1234').masked()).toBe('***234');
    expect(ok('AB1234567').masked()).toBe('******567');
  });

  it('recusa CPF com dígito verificador errado', () => {
    expect(ok('52998224725').kind).toBe('CPF');
    expect(Document.create('52998224726').isLeft()).toBe(true);
  });

  it('recusa CPF com todos os dígitos repetidos', () => {
    expect(Document.create('11111111111').isLeft()).toBe(true);
    expect(Document.create('111.111.111-11').isLeft()).toBe(true);
  });

  it('recusa passaporte curto, longo ou com símbolos', () => {
    for (const raw of ['AB123', 'AB12345678', 'AB-12345', '', '   ']) {
      expect(Document.create(raw).isLeft(), raw).toBe(true);
    }
  });

  it('aceita passaportes só com dígitos (6 a 9)', () => {
    expect(ok('123456789').kind).toBe('PASSPORT');
    expect(ok('123456').value).toBe('123456');
  });

  it('aceita e recusa exatamente o mesmo que o schema dos contratos', () => {
    const inputs = [
      '52998224725',
      '529.982.247-25',
      '52998224726',
      '11111111111',
      '123456789',
      '123456',
      '12345',
      '1234567890',
      'fx123456',
      'AB-12345',
      'AB12345678',
      '123.456',
      '',
      '   ',
    ];
    for (const raw of inputs) {
      expect(Document.create(raw).isRight(), raw).toBe(
        passengerInput.shape.document.safeParse(raw).success,
      );
    }
  });

  it('o erro aponta o campo document', () => {
    const result = Document.create('x');
    if (result.isRight()) throw new Error('esperava erro');
    expect(result.value.fields?.[0]?.field).toBe('document');
  });
});
