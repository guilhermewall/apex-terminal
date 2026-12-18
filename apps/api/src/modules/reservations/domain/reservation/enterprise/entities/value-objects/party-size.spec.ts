import { describe, expect, it } from 'vitest';
import { PartySize } from './party-size';

describe('PartySize', () => {
  it('aceita 1 e 50 (limites)', () => {
    for (const n of [1, 25, 50]) {
      const result = PartySize.create(n);
      if (result.isLeft()) throw result.value;
      expect(result.value.value).toBe(n);
    }
  });

  it('recusa 0, 51, negativos, fracionários e NaN', () => {
    for (const n of [0, 51, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(PartySize.create(n).isLeft(), String(n)).toBe(true);
    }
  });

  it('o erro aponta o campo partySize', () => {
    const result = PartySize.create(0);
    if (result.isRight()) throw new Error('esperava erro');
    expect(result.value.fields?.[0]?.field).toBe('partySize');
  });
});
