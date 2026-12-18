import { describe, expect, it } from 'vitest';
import { resolveClientIp } from './client-ip';

const SECRET = 's'.repeat(40);
const req = (headers: Record<string, string>, ip = '10.0.0.1') => ({ headers, ip }) as never;

describe('resolveClientIp', () => {
  it('com o segredo correto e um IP válido, usa o IP do cliente', () => {
    expect(
      resolveClientIp(
        req({ 'x-apex-bff-secret': SECRET, 'x-apex-client-ip': '203.0.113.7' }),
        SECRET,
      ),
    ).toBe('203.0.113.7');
    expect(
      resolveClientIp(
        req({ 'x-apex-bff-secret': SECRET, 'x-apex-client-ip': '2001:db8::1' }),
        SECRET,
      ),
    ).toBe('2001:db8::1');
  });

  it.each([
    ['sem segredo', { 'x-apex-client-ip': '203.0.113.7' }],
    ['segredo errado', { 'x-apex-bff-secret': 'x'.repeat(40), 'x-apex-client-ip': '203.0.113.7' }],
    [
      'segredo de tamanho diferente',
      { 'x-apex-bff-secret': 'x', 'x-apex-client-ip': '203.0.113.7' },
    ],
    ['IP inválido', { 'x-apex-bff-secret': SECRET, 'x-apex-client-ip': 'não-é-ip' }],
    ['IP com lixo', { 'x-apex-bff-secret': SECRET, 'x-apex-client-ip': '1.2.3.4, 5.6.7.8' }],
    ['sem IP', { 'x-apex-bff-secret': SECRET }],
  ])('%s: cai no req.ip', (_l, headers) => {
    expect(resolveClientIp(req(headers), SECRET)).toBe('10.0.0.1');
  });
});
