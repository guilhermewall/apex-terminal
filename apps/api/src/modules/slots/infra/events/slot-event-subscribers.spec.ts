import { describe, expect, it, vi } from 'vitest';
import { DomainEvents } from '@/core/events/domain-events';
import { RevalidateWebCacheHandler } from '@/core/events/revalidate-web-cache.handler';
import { DetachedBackgroundJobs } from '@/infra/events/detached-background-jobs';
import { FakeWebCacheRevalidator } from '@test/fakes/fake-web-cache-revalidator';
import { SlotEventSubscribers } from './slot-event-subscribers';

describe('SlotEventSubscribers', () => {
  function setup() {
    const domainEvents = new DomainEvents();
    const register = vi.spyOn(domainEvents, 'register');
    const sut = new SlotEventSubscribers(
      domainEvents,
      new FakeWebCacheRevalidator(),
      new DetachedBackgroundJobs({ error: vi.fn() }),
    );
    return { register, sut };
  }

  it('liga a revalidação do cache em slot.created e slot.removed, pós-commit', () => {
    const { register, sut } = setup();

    sut.onModuleInit();

    expect(register.mock.calls.map(([name, handler, phase]) => [name, phase, handler])).toEqual([
      ['slot.created', 'post-commit', expect.any(RevalidateWebCacheHandler)],
      ['slot.removed', 'post-commit', expect.any(RevalidateWebCacheHandler)],
    ]);
  });

  it('subir duas vezes no mesmo DomainEvents não duplica', () => {
    const { register, sut } = setup();

    sut.onModuleInit();
    sut.onModuleInit();

    expect(register).toHaveBeenCalledTimes(2);
  });
});
