import { describe, expect, it, vi } from 'vitest';
import { DetachedBackgroundJobs } from '@/infra/events/detached-background-jobs';
import { RevalidateWebCacheHandler } from './revalidate-web-cache.handler';
import { WebCacheRevalidator, type WebCacheTag } from './web-cache-revalidator';
import type { DomainEvent } from './domain-event';

class NeverResolvingRevalidator extends WebCacheRevalidator {
  calls: WebCacheTag[][] = [];
  revalidate(tags: WebCacheTag[]): Promise<void> {
    this.calls.push(tags);
    return new Promise(() => undefined);
  }
}

const event = { name: 'slot.created', occurredAt: new Date() } as unknown as DomainEvent;

describe('RevalidateWebCacheHandler', () => {
  it('entrega a revalidação de `slots` a BackgroundJobs com o rótulo revalidate-web-cache', async () => {
    const jobs = new DetachedBackgroundJobs({ error: vi.fn() });
    const run = vi.spyOn(jobs, 'run');
    const revalidator = new NeverResolvingRevalidator();
    const sut = new RevalidateWebCacheHandler(revalidator, jobs);

    await sut.handle(event);

    expect(run).toHaveBeenCalledExactlyOnceWith('revalidate-web-cache', expect.any(Function));
    expect(revalidator.calls).toEqual([['slots']]);
  });

  it('não espera o revalidador: um que nunca resolve não trava o handle', async () => {
    const jobs = new DetachedBackgroundJobs({ error: vi.fn() });
    const sut = new RevalidateWebCacheHandler(new NeverResolvingRevalidator(), jobs);

    // Se o handle esperasse o revalidador, esta promessa nunca resolveria e o teste estouraria.
    await expect(sut.handle(event)).resolves.toBeUndefined();
    expect(jobs.pendingCount()).toBe(1);
  });
});
