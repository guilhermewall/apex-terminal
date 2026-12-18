import { describe, expect, it } from 'vitest';
import { parsePublicSearch } from './search';

const NOW = new Date('2026-12-17T15:00:00.000Z'); // 12:00 em São Paulo
const TODAY = '2026-12-17';

describe('parsePublicSearch', () => {
  it('sem parâmetros: ALL, hoje em São Paulo, any e 2 pessoas', () => {
    expect(parsePublicSearch({}, NOW)).toEqual({
      type: 'ALL',
      date: TODAY,
      period: 'any',
      people: 2,
    });
  });

  it('hoje é o dia de São Paulo, não o UTC', () => {
    // 01:00Z do dia 18 ainda é 22:00 do dia 17 em São Paulo.
    expect(parsePublicSearch({}, new Date('2026-12-18T01:00:00.000Z')).date).toBe('2026-12-17');
  });

  it('lê tipo, data, periodo e pessoas', () => {
    expect(
      parsePublicSearch({ tipo: 'GATE', data: '2026-12-20', periodo: 'night', pessoas: '8' }, NOW),
    ).toEqual({ type: 'GATE', date: '2026-12-20', period: 'night', people: 8 });
  });

  it('valor inválido cai no default', () => {
    expect(
      parsePublicSearch({ tipo: 'xyz', data: 'abc', periodo: 'tarde', pessoas: 'muitas' }, NOW),
    ).toEqual({ type: 'ALL', date: TODAY, period: 'any', people: 2 });
    expect(parsePublicSearch({ data: '2026-02-31' }, NOW).date).toBe(TODAY);
    expect(parsePublicSearch({ pessoas: '2.5' }, NOW).people).toBe(2);
  });

  it('pessoas vai de 1 a 30', () => {
    expect(parsePublicSearch({ pessoas: '0' }, NOW).people).toBe(1);
    expect(parsePublicSearch({ pessoas: '-4' }, NOW).people).toBe(1);
    expect(parsePublicSearch({ pessoas: '99' }, NOW).people).toBe(30);
    expect(parsePublicSearch({ pessoas: '30' }, NOW).people).toBe(30);
  });

  it('data fora de 2000–2099 vira hoje (9999-12-31 derrubava a API com 500)', () => {
    expect(parsePublicSearch({ data: '9999-12-31' }, NOW).date).toBe(TODAY);
    expect(parsePublicSearch({ data: '2100-01-01' }, NOW).date).toBe(TODAY);
    expect(parsePublicSearch({ data: '2099-12-31' }, NOW).date).toBe(TODAY); // além de +90
  });

  it('data passada vira hoje', () => {
    expect(parsePublicSearch({ data: '2020-01-01' }, NOW).date).toBe(TODAY);
    expect(parsePublicSearch({ data: '2026-12-16' }, NOW).date).toBe(TODAY);
    expect(parsePublicSearch({ data: TODAY }, NOW).date).toBe(TODAY);
  });

  it('data aceita até hoje + 90 dias; depois disso vira hoje', () => {
    expect(parsePublicSearch({ data: '2027-03-17' }, NOW).date).toBe('2027-03-17'); // +90
    expect(parsePublicSearch({ data: '2027-03-18' }, NOW).date).toBe(TODAY); // +91
  });

  it('arrays usam o primeiro valor', () => {
    expect(
      parsePublicSearch({ tipo: ['VIP', 'GATE'], pessoas: ['5', '9'], periodo: ['morning'] }, NOW),
    ).toMatchObject({ type: 'VIP', people: 5, period: 'morning' });
  });
});
