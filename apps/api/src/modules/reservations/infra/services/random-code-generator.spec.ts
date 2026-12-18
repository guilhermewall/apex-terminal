import { describe, expect, it } from 'vitest';
import { ReservationCode } from '../../domain/reservation/enterprise/entities/value-objects/reservation-code';
import { RandomCodeGenerator } from './random-code-generator';

describe('RandomCodeGenerator', () => {
  it('só gera códigos que o ReservationCode aceita (sem I, O, 0, 1)', () => {
    const sut = new RandomCodeGenerator();
    for (let i = 0; i < 2_000; i += 1) {
      const code = sut.generate();
      expect(ReservationCode.create(code).isRight(), code).toBe(true);
    }
  });

  it('varia: 200 códigos não saem todos iguais', () => {
    const sut = new RandomCodeGenerator();
    const codes = new Set(Array.from({ length: 200 }, () => sut.generate()));
    expect(codes.size).toBeGreaterThan(150);
  });
});
