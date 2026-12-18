import { ReservationStatus } from '@apex/contracts';
import { describe, expect, it } from 'vitest';
import { STATUS_META } from './status';

describe('STATUS_META', () => {
  it('cobre todos os status do contrato com os rótulos do protótipo', () => {
    expect(Object.keys(STATUS_META).sort()).toEqual([...ReservationStatus.options].sort());
    expect(STATUS_META.PENDING.label).toBe('Pendente');
    expect(STATUS_META.CONFIRMED.label).toBe('Confirmada');
    expect(STATUS_META.CHECKED_IN.label).toBe('Check-in feito');
    expect(STATUS_META.COMPLETED.label).toBe('Concluída');
    expect(STATUS_META.CANCELLED.label).toBe('Cancelada');
  });

  it('o tone aponta para os tokens --color-status-* de globals.css', () => {
    expect(STATUS_META.PENDING.tone).toBe('pending');
    expect(STATUS_META.CONFIRMED.tone).toBe('confirmed');
    expect(STATUS_META.CHECKED_IN.tone).toBe('checked-in');
    expect(STATUS_META.COMPLETED.tone).toBe('completed');
    expect(STATUS_META.CANCELLED.tone).toBe('cancelled');
  });
});
