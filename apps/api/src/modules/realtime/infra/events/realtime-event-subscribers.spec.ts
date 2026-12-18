import { realtimeEventTypes } from '@apex/contracts';
import { describe, expect, it, vi } from 'vitest';
import { DomainEvents } from '@/core/events/domain-events';
import { PublishRealtimeEventHandler } from '../../domain/application/publish-realtime-event.handler';
import { InMemoryRealtimeHub } from '../in-memory-realtime-hub';
import { RealtimeEventSubscribers } from './realtime-event-subscribers';

describe('RealtimeEventSubscribers', () => {
  function setup() {
    const domainEvents = new DomainEvents();
    const register = vi.spyOn(domainEvents, 'register');
    const sut = new RealtimeEventSubscribers(domainEvents, new InMemoryRealtimeHub());
    return { register, sut };
  }

  it('liga a publicação no hub nos 7 tipos do contrato (reservation.*, slot.*), pós-commit', () => {
    const { register, sut } = setup();

    sut.onModuleInit();

    expect(register.mock.calls.map(([name, handler, phase]) => [name, phase, handler])).toEqual(
      realtimeEventTypes.map((name) => [
        name,
        'post-commit',
        expect.any(PublishRealtimeEventHandler),
      ]),
    );
  });

  it('subir duas vezes no mesmo DomainEvents não duplica', () => {
    const { register, sut } = setup();

    sut.onModuleInit();
    sut.onModuleInit();

    expect(register).toHaveBeenCalledTimes(realtimeEventTypes.length);
  });
});
