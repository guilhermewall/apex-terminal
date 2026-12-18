import { describe, expect, it } from 'vitest';
import { addDays, saoPauloDateOf, saoPauloDayRange, saoPauloInstant } from './sao-paulo-day';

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

describe('saoPauloDateOf', () => {
  it('devolve o dia civil de Brasília de um instante UTC', () => {
    expect(saoPauloDateOf(new Date('2026-12-17T14:00:00Z'))).toBe('2026-12-17');
    // 02:30Z do dia 18 ainda é 23:30 do dia 17 em Brasília.
    expect(saoPauloDateOf(new Date('2026-12-18T02:30:00Z'))).toBe('2026-12-17');
    // 03:00Z em ponto já é o dia 18 em Brasília.
    expect(saoPauloDateOf(new Date('2026-12-18T03:00:00Z'))).toBe('2026-12-18');
  });
});

describe('addDays', () => {
  it('soma e subtrai dias de uma data YYYY-MM-DD, atravessando mês e ano', () => {
    expect(addDays('2026-12-17', 1)).toBe('2026-12-18');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -2)).toBe('2026-12-30');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('saoPauloInstant', () => {
  it('converte hora e minuto de Brasília em instante UTC', () => {
    expect(saoPauloInstant('2026-12-17', 15, 0).toISOString()).toBe('2026-12-17T18:00:00.000Z');
    expect(saoPauloInstant('2026-12-17', 22, 30).toISOString()).toBe('2026-12-18T01:30:00.000Z');
  });
});
