import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  formatDateFull,
  formatDateTime,
  formatDayCompact,
  formatHistoryWhen,
  formatDayLong,
  formatDayShort,
  formatRemaining,
  formatTime,
  minutesFromDayStart,
  saoPauloInstant,
  saoPauloToday,
  toLocalDate,
} from './datetime';

const originalTz = process.env.TZ;

// O fuso do processo nunca pode vazar para a interface: roda em UTC, Tóquio e São Paulo.
describe.each(['UTC', 'Asia/Tokyo', 'America/Sao_Paulo'])('formatação com TZ=%s', (tz) => {
  beforeEach(() => {
    process.env.TZ = tz;
  });
  afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  });

  it('mostra 01:30Z como 22:30 do dia anterior em São Paulo', () => {
    expect(formatTime('2026-12-18T01:30:00Z')).toBe('22:30');
    expect(formatDayShort('2026-12-18T01:30:00Z')).toBe('17 dez');
    expect(formatDayLong('2026-12-18T01:30:00Z')).toBe('quinta-feira, 17 de dezembro');
    expect(formatDateTime('2026-12-18T01:30:00Z')).toBe('17 dez, 22:30');
    expect(toLocalDate('2026-12-18T01:30:00Z')).toBe('2026-12-17');
  });

  it('formata 15:00 de Brasília (18:00Z)', () => {
    expect(formatTime('2026-12-17T18:00:00Z')).toBe('15:00');
    expect(formatDayShort('2026-12-17T18:00:00Z')).toBe('17 dez');
  });

  it('a meia-noite de São Paulo (03:00Z) já é o dia seguinte', () => {
    expect(toLocalDate('2026-12-18T02:59:59Z')).toBe('2026-12-17');
    expect(toLocalDate('2026-12-18T03:00:00Z')).toBe('2026-12-18');
    expect(formatTime('2026-12-18T03:00:00Z')).toBe('00:00');
  });

  it('formatos do Detalhe: data completa, compacta e quando do histórico (São Paulo)', () => {
    // 01:30Z de sexta 18 = 22:30 de quinta 17 em São Paulo.
    expect(formatDateFull('2026-12-18T01:30:00Z')).toBe('Quinta, 17 de dezembro de 2026');
    expect(formatDayCompact('2026-12-18T01:30:00Z')).toBe('Qui, 17 dez');
    expect(formatHistoryWhen('2026-12-18T01:30:00Z')).toBe('17 dez às 22:30');
    expect(formatDateFull('2026-12-19T15:00:00Z')).toBe('Sábado, 19 de dezembro de 2026');
    expect(formatDayCompact('2026-12-19T15:00:00Z')).toBe('Sáb, 19 dez');
  });

  it('saoPauloToday usa o dia local de São Paulo, não o UTC', () => {
    expect(saoPauloToday(new Date('2026-12-18T02:00:00Z'))).toBe('2026-12-17');
    expect(saoPauloToday(new Date('2026-12-18T02:59:59.999Z'))).toBe('2026-12-17');
    expect(saoPauloToday(new Date('2026-12-18T03:00:00Z'))).toBe('2026-12-18');
  });
});

describe('formatRemaining', () => {
  const MIN = 60_000;
  it('combina horas e minutos', () => {
    expect(formatRemaining(200 * MIN)).toBe('3 h 20 min');
  });
  it('omite a parte zerada', () => {
    expect(formatRemaining(180 * MIN)).toBe('3 h');
    expect(formatRemaining(40 * MIN)).toBe('40 min');
  });
  it('trunca segundos', () => {
    expect(formatRemaining(200 * MIN + 59_999)).toBe('3 h 20 min');
  });
  it('menos de 1 min (inclui zero e negativo)', () => {
    expect(formatRemaining(59_999)).toBe('menos de 1 min');
    expect(formatRemaining(0)).toBe('menos de 1 min');
    expect(formatRemaining(-5 * MIN)).toBe('menos de 1 min');
  });
});

describe('minutesFromDayStart', () => {
  it('minutos desde 00:00 do dia em São Paulo, nunca no fuso da máquina', () => {
    expect(minutesFromDayStart('2026-12-17T12:00:00.000Z', '2026-12-17')).toBe(9 * 60);
    expect(minutesFromDayStart('2026-12-18T00:15:00.000Z', '2026-12-17')).toBe(21 * 60 + 15);
  });

  it('passa de 1440 no dia seguinte e fica negativo no anterior', () => {
    // 00:30 de 18/12 em São Paulo
    expect(minutesFromDayStart('2026-12-18T03:30:00.000Z', '2026-12-17')).toBe(24 * 60 + 30);
    // 23:00 de 16/12 em São Paulo
    expect(minutesFromDayStart('2026-12-17T02:00:00.000Z', '2026-12-17')).toBe(-60);
  });
});

// O formulário de novo slot manda HH:MM do dia do board, em São Paulo; a API quer o instante ISO.
describe.each(['UTC', 'Asia/Tokyo', 'America/Sao_Paulo'])('saoPauloInstant com TZ=%s', (tz) => {
  beforeEach(() => {
    process.env.TZ = tz;
  });
  afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  });

  it('HH:MM de São Paulo (UTC−3) vira o instante ISO em UTC', () => {
    expect(saoPauloInstant('2026-12-17', '15:00')).toBe('2026-12-17T18:00:00.000Z');
    expect(saoPauloInstant('2026-12-17', '06:00')).toBe('2026-12-17T09:00:00.000Z');
    expect(saoPauloInstant('2026-12-17', '00:00')).toBe('2026-12-17T03:00:00.000Z');
  });

  it('23:59 cai no dia seguinte em UTC, e volta como 23:59 do mesmo dia em São Paulo', () => {
    const iso = saoPauloInstant('2026-12-17', '23:59');
    expect(iso).toBe('2026-12-18T02:59:00.000Z');
    expect(formatTime(iso)).toBe('23:59');
    expect(toLocalDate(iso)).toBe('2026-12-17');
    expect(minutesFromDayStart(iso, '2026-12-17')).toBe(23 * 60 + 59);
  });

  it('virada de ano e de mês', () => {
    expect(saoPauloInstant('2026-12-31', '23:30')).toBe('2027-01-01T02:30:00.000Z');
    expect(saoPauloInstant('2027-02-28', '22:00')).toBe('2027-03-01T01:00:00.000Z');
  });
});
