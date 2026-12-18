import { describe, expect, it } from 'vitest';
import { safeNext } from './safe-next';

describe('safeNext', () => {
  it('aceita caminhos internos e mantém a query', () => {
    expect(safeNext('/reservations')).toBe('/reservations');
    expect(safeNext('/reservations?date=2026-12-17')).toBe('/reservations?date=2026-12-17');
    expect(safeNext('/reservations/new?slotId=abc&partySize=2')).toBe(
      '/reservations/new?slotId=abc&partySize=2',
    );
  });

  it('cai em /reservations sem valor', () => {
    expect(safeNext(null)).toBe('/reservations');
    expect(safeNext(undefined)).toBe('/reservations');
    expect(safeNext('')).toBe('/reservations');
  });

  it.each([
    'https://evil.com',
    'http://evil.com/reservations',
    '//evil.com',
    '/\\evil',
    '\\\\evil.com',
    '/\\/evil.com',
    'javascript:alert(1)',
    'reservations',
    '%2F%2Fevil.com',
    '/%2F%2Fevil.com',
    '/%5Cevil.com',
    '/%5C%5Cevil.com',
    '/\t/evil.com',
    '/\n/evil.com',
    ' //evil.com',
    '/%09/evil.com',
  ])('bloqueia redirecionamento aberto: %j', (value) => {
    expect(safeNext(value)).toBe('/reservations');
  });

  it('não devolve /login (evita laço de redirecionamento)', () => {
    expect(safeNext('/login')).toBe('/reservations');
    expect(safeNext('/login?next=/reservations')).toBe('/reservations');
  });

  it('recusa valores longos demais', () => {
    expect(safeNext(`/reservations?q=${'a'.repeat(3000)}`)).toBe('/reservations');
  });
});
