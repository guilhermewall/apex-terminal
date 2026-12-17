import { describe, expect, it } from 'vitest';
import { formatSaoPauloTime } from './format-sao-paulo-time';

describe('formatSaoPauloTime', () => {
  it('formata em America/Sao_Paulo (UTC-3) no padrão HH:mm', () => {
    expect(formatSaoPauloTime(new Date('2026-12-18T17:00:00Z'))).toBe('14:00');
    expect(formatSaoPauloTime(new Date('2026-12-18T02:30:00Z'))).toBe('23:30');
    expect(formatSaoPauloTime(new Date('2026-12-18T03:00:00Z'))).toBe('00:00');
  });
});
