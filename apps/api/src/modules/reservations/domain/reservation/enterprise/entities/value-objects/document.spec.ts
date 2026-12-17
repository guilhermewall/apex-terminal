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

  it('o erro aponta o campo document', () => {
    const result = Document.create('x');
    if (result.isRight()) throw new Error('esperava erro');
    expect(result.value.fields?.[0]?.field).toBe('document');
  });
});
