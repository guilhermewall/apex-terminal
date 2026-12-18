import { describe, expect, it } from 'vitest';
import { Passenger } from './passenger';
import { makePassenger } from '@test/factories/make-reservation';

describe('Passenger', () => {
  it('normaliza nome (trim) e matrícula (maiúsculas)', () => {
    const p = makePassenger({ fullName: '  Maria Souza ', aircraftRegistration: ' pr-abc ' });
    expect(p.fullName).toBe('Maria Souza');
    expect(p.aircraftRegistration).toBe('PR-ABC');
  });

  it('aceita matrícula nula e transforma matrícula em branco em null', () => {
    expect(makePassenger({ aircraftRegistration: null }).aircraftRegistration).toBeNull();
    expect(makePassenger({ aircraftRegistration: '   ' }).aircraftRegistration).toBeNull();
    expect(makePassenger({ aircraftRegistration: '' }).aircraftRegistration).toBeNull();
  });

  it('recusa nome vazio ou só com espaços, apontando passenger.fullName', () => {
    const base = makePassenger();
    for (const fullName of ['', '   ']) {
      const result = Passenger.create({
        fullName,
        document: base.document,
        email: base.email,
        aircraftRegistration: null,
      });
      if (result.isRight()) throw new Error('esperava erro');
      expect(result.value.fields?.[0]?.field).toBe('passenger.fullName');
    }
  });
});
