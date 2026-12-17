import { describe, expect, it } from 'vitest';
import { left, right, type Either } from './either';

describe('Either', () => {
  it('left/right expõem isLeft/isRight e value', () => {
    const l: Either<string, number> = left('erro');
    const r: Either<string, number> = right(42);

    expect(l.isLeft()).toBe(true);
    expect(l.isRight()).toBe(false);
    expect(l.value).toBe('erro');
    expect(r.isRight()).toBe(true);
    expect(r.isLeft()).toBe(false);
    expect(r.value).toBe(42);
  });

  it('estreita o tipo via isLeft/isRight', () => {
    const e: Either<string, number> = right(1);
    if (e.isRight()) {
      const n: number = e.value;
      expect(n).toBe(1);
    } else {
      throw new Error('esperava Right');
    }
  });
});
