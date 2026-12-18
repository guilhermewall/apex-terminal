import { describe, expect, it } from 'vitest';
import { sortKeysDeep } from './sort-keys';

describe('sortKeysDeep', () => {
  it('ordena as chaves de objetos aninhados e preserva a ordem dos arrays', () => {
    const sorted = sortKeysDeep({ b: 1, a: { d: [3, 1, { z: 1, y: 2 }], c: null } });

    expect(JSON.stringify(sorted)).toBe('{"a":{"c":null,"d":[3,1,{"y":2,"z":1}]},"b":1}');
  });

  it('mantém valores primitivos e não muta a entrada', () => {
    const input = { b: 1, a: 2 };

    expect(sortKeysDeep('x')).toBe('x');
    expect(sortKeysDeep(5)).toBe(5);
    sortKeysDeep(input);
    expect(Object.keys(input)).toEqual(['b', 'a']);
  });

  it('dá a mesma saída para a mesma estrutura em ordens diferentes', () => {
    const a = JSON.stringify(sortKeysDeep({ x: { b: 1, a: 2 }, y: 1 }));
    const b = JSON.stringify(sortKeysDeep({ y: 1, x: { a: 2, b: 1 } }));

    expect(a).toBe(b);
  });
});
