import { describe, expect, it } from 'vitest';
import { TimeWindow } from './time-window';

const at = (hhmm: string): Date => new Date(`2026-12-18T${hhmm}:00.000Z`);

const win = (start: string, end: string): TimeWindow => {
  const result = TimeWindow.create(at(start), at(end));
  if (result.isLeft()) throw result.value;
  return result.value;
};

describe('TimeWindow', () => {
  it('considera [14:00,16:00) e [16:00,17:00) sem sobreposição', () => {
    expect(win('14:00', '16:00').overlaps(win('16:00', '17:00'))).toBe(false);
    expect(win('16:00', '17:00').overlaps(win('14:00', '16:00'))).toBe(false);
  });

  it('detecta sobreposição parcial', () => {
    expect(win('14:00', '16:00').overlaps(win('15:00', '17:00'))).toBe(true);
    expect(win('15:00', '17:00').overlaps(win('14:00', '16:00'))).toBe(true);
  });

  it('detecta sobreposição por contenção', () => {
    expect(win('14:00', '18:00').overlaps(win('15:00', '16:00'))).toBe(true);
  });

  it('recusa fim igual ou anterior ao início', () => {
    for (const [s, e] of [
      ['14:00', '14:00'],
      ['15:00', '14:00'],
    ] as const) {
      const result = TimeWindow.create(at(s), at(e));
      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.code).toBe('VALIDATION_ERROR');
        expect(result.value.fields).toEqual([
          { field: 'endsAt', message: 'O fim precisa ser depois do início.' },
        ]);
      }
    }
  });

  it('expõe a duração em ms', () => {
    expect(win('14:00', '16:00').durationMs).toBe(2 * 60 * 60 * 1000);
  });

  it('é imutável: mutar as datas devolvidas não altera a janela', () => {
    const w = win('14:00', '16:00');

    w.startsAt.setTime(0);
    w.endsAt.setTime(0);

    expect(w.startsAt).toEqual(at('14:00'));
    expect(w.endsAt).toEqual(at('16:00'));
  });
});
