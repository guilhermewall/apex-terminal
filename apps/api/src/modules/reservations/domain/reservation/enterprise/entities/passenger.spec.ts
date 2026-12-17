import { describe, expect, it } from 'vitest';
import { makePassenger } from '@test/factories/make-reservation';

describe('Passenger', () => {
  it('normaliza nome (trim) e matrícula (maiúsculas)', () => {
    const p = makePassenger({ fullName: '  Maria Souza ', aircraftRegistration: ' pr-abc ' });
    expect(p.fullName).toBe('Maria Souza');
    expect(p.aircraftRegistration).toBe('PR-ABC');
  });

  it('aceita matrícula nula', () => {
    expect(makePassenger({ aircraftRegistration: null }).aircraftRegistration).toBeNull();
  });
});
