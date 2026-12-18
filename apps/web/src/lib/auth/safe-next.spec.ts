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
    // Segmentos de ponto que o parser de URL normaliza para "//evil.com"
    '/..//evil.com',
    '/.//evil.com',
    '/%2e%2e//evil.com',
    '/a/..//evil.com',
    '/./%2Fevil',
    '/%2e/%2fevil.com',
    '/..%2F/evil.com',
    // Duplamente codificados
    '/%252e%252e//evil.com',
    '/%252F%252Fevil.com',
    '/%255Cevil.com',
  ])('bloqueia redirecionamento aberto: %j', (value) => {
    expect(safeNext(value)).toBe('/reservations');
  });

  it('aceita destinos legítimos com espaço codificado', () => {
    expect(safeNext('/reservations?q=a%20b')).toBe('/reservations?q=a%20b');
    expect(safeNext('/reservations?q=a+b')).toBe('/reservations?q=a+b');
  });

  it('o resultado nunca resolve para outra origem', () => {
    const inputs = ['/..//evil.com', '/%2e%2e//evil.com', '/a/..//evil.com', '/.//evil.com'];
    for (const input of inputs) {
      expect(new URL(safeNext(input), 'https://web.test').origin).toBe('https://web.test');
    }
  });

  it('não devolve /login (evita laço de redirecionamento)', () => {
    expect(safeNext('/login')).toBe('/reservations');
    expect(safeNext('/login?next=/reservations')).toBe('/reservations');
  });

  it('recusa valores longos demais', () => {
    expect(safeNext(`/reservations?q=${'a'.repeat(3000)}`)).toBe('/reservations');
  });
});
