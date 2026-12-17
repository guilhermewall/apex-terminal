import { describe, expect, it } from 'vitest';
import { saoPauloDayRange } from './sao-paulo-day';

describe('saoPauloDayRange', () => {
  it('converte o dia de São Paulo (UTC-3) em intervalo UTC semiaberto', () => {
    const { start, end } = saoPauloDayRange('2026-12-17');
    expect(start.toISOString()).toBe('2026-12-17T03:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-18T03:00:00.000Z');
  });

  it('inclui 23:30 de Brasília (02:30Z do dia seguinte) e exclui 21:30 do dia anterior (00:30Z)', () => {
    const { start, end } = saoPauloDayRange('2026-12-17');
    const inside = new Date('2026-12-18T02:30:00Z').getTime();
    const outside = new Date('2026-12-17T00:30:00Z').getTime();
    expect(inside >= start.getTime() && inside < end.getTime()).toBe(true);
    expect(outside >= start.getTime() && outside < end.getTime()).toBe(false);
  });

  it('o fim é exclusivo: 00:00 de Brasília do dia seguinte já é outro dia', () => {
    const { end } = saoPauloDayRange('2026-12-17');
    expect(end.getTime()).toBe(new Date('2026-12-18T03:00:00Z').getTime());
  });

  it('atravessa virada de mês e ano', () => {
    expect(saoPauloDayRange('2026-12-31').end.toISOString()).toBe('2027-01-01T03:00:00.000Z');
  });

  it.each(['2026-13-01', '2026-02-30', '17/12/2026', '2026-12-1', '', 'abc'])(
    'rejeita data malformada ou inexistente: %s',
    (bad) => {
      expect(() => saoPauloDayRange(bad)).toThrow();
    },
  );
});
