import { describe, expect, it } from 'vitest';
import { ReservationCode } from './reservation-code';

describe('ReservationCode', () => {
  it('aceita APX- seguido de 4 caracteres do alfabeto sem ambiguidade', () => {
    const result = ReservationCode.create('APX-K7QM');
    if (result.isLeft()) throw result.value;
    expect(result.value.value).toBe('APX-K7QM');
  });

  it('recusa caracteres ambíguos (I, O, 0, 1)', () => {
    for (const raw of ['APX-I234', 'APX-O234', 'APX-0234', 'APX-1234']) {
      expect(ReservationCode.create(raw).isLeft(), raw).toBe(true);
    }
  });

  it('recusa tamanho, prefixo e caixa errados', () => {
    for (const raw of ['APX-K7Q', 'APX-K7QMX', 'XPA-K7QM', 'apx-k7qm', 'APXK7QM', '']) {
      expect(ReservationCode.create(raw).isLeft(), raw).toBe(true);
    }
  });
});
