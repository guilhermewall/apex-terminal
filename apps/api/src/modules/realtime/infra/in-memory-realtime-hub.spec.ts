import type { RealtimeEvent } from '@apex/contracts';
import { describe, expect, it, vi } from 'vitest';
import { InMemoryRealtimeHub } from './in-memory-realtime-hub';

const event: RealtimeEvent = {
  type: 'slot.created',
  slotId: '0b9d6a52-7c5e-4d8a-9d55-2f5c6a1e3b10',
  reservationId: null,
  occurredAt: '2026-12-18T12:00:00.000Z',
};

describe('InMemoryRealtimeHub', () => {
  it('publica para todos os inscritos, de qualquer usuário', () => {
    const hub = new InMemoryRealtimeHub();
    const a = vi.fn();
    const b = vi.fn();
    const c = vi.fn();
    hub.subscribe('u1', a);
    hub.subscribe('u1', b);
    hub.subscribe('u2', c);

    hub.publish(event);

    for (const listener of [a, b, c]) expect(listener).toHaveBeenCalledExactlyOnceWith(event);
  });

  it('valida contra o contrato uma vez por publicação: chaves extras saem antes de chegar aos inscritos', () => {
    const hub = new InMemoryRealtimeHub();
    const a = vi.fn();
    const b = vi.fn();
    hub.subscribe('u1', a);
    hub.subscribe('u2', b);

    hub.publish({ ...event, passengerName: 'Maria Souza', code: 'APX-K7QM' } as RealtimeEvent);

    for (const listener of [a, b]) {
      expect(listener).toHaveBeenCalledExactlyOnceWith(event);
      expect(Object.keys(listener.mock.calls[0]![0]).sort()).toEqual([
        'occurredAt',
        'reservationId',
        'slotId',
        'type',
      ]);
    }
    // Um só objeto validado para todos os streams.
    expect(a.mock.calls[0]![0]).toBe(b.mock.calls[0]![0]);
  });

  it('evento fora do contrato lança e não chega a ninguém', () => {
    const hub = new InMemoryRealtimeHub();
    const listener = vi.fn();
    hub.subscribe('u1', listener);

    expect(() =>
      hub.publish({ ...event, type: 'reservation.renamed' } as unknown as RealtimeEvent),
    ).toThrow();
    expect(listener).not.toHaveBeenCalled();
  });

  it('a função devolvida cancela a inscrição (e chamar de novo não faz nada)', () => {
    const hub = new InMemoryRealtimeHub();
    const listener = vi.fn();
    const unsubscribe = hub.subscribe('u1', listener);

    unsubscribe?.();
    unsubscribe?.();
    hub.publish(event);

    expect(listener).not.toHaveBeenCalled();
    expect(hub.subscriberCount('u1')).toBe(0);
  });

  it('o 6º subscribe do mesmo usuário dá null; o de outro usuário não', () => {
    const hub = new InMemoryRealtimeHub();
    const subs = Array.from({ length: 5 }, () => hub.subscribe('u1', vi.fn()));

    expect(subs.every((s) => typeof s === 'function')).toBe(true);
    expect(hub.subscribe('u1', vi.fn())).toBeNull();
    expect(hub.subscribe('u2', vi.fn())).toBeTypeOf('function');
  });

  it('cancelar uma inscrição libera a vaga do limite', () => {
    const hub = new InMemoryRealtimeHub();
    const subs = Array.from({ length: 5 }, () => hub.subscribe('u1', vi.fn()));

    subs[0]?.();

    expect(hub.subscribe('u1', vi.fn())).toBeTypeOf('function');
  });

  it('um listener que lança não impede os outros e o erro vai para onListenerError', () => {
    const onListenerError = vi.fn();
    const hub = new InMemoryRealtimeHub({ onListenerError });
    const boom = new Error('socket fechado');
    const after = vi.fn();
    hub.subscribe('u1', () => {
      throw boom;
    });
    hub.subscribe('u2', after);

    expect(() => hub.publish(event)).not.toThrow();

    expect(after).toHaveBeenCalledExactlyOnceWith(event);
    expect(onListenerError).toHaveBeenCalledExactlyOnceWith(boom);
  });
});
