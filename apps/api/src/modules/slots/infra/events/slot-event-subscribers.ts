import { Injectable, type OnModuleInit } from '@nestjs/common';
import { BackgroundJobs } from '@/core/events/background-jobs';
import { DomainEvents } from '@/core/events/domain-events';
import { RevalidateWebCacheHandler } from '@/core/events/revalidate-web-cache.handler';
import { WebCacheRevalidator } from '@/core/events/web-cache-revalidator';

const SLOT_EVENT_NAMES = ['slot.created', 'slot.removed'] as const;

/** Instâncias já ligadas: subir duas vezes no mesmo DomainEvents é inofensivo. */
const registered = new WeakSet<DomainEvents>();

/**
 * Pós-commit de slot: um slot novo ou removido muda a vitrine pública, então o cache `slots` do
 * web é revalidado (em segundo plano). O SSE desses eventos é ligado pelo módulo de tempo real.
 */
@Injectable()
export class SlotEventSubscribers implements OnModuleInit {
  constructor(
    private readonly domainEvents: DomainEvents,
    private readonly revalidator: WebCacheRevalidator,
    private readonly jobs: BackgroundJobs,
  ) {}

  onModuleInit(): void {
    if (registered.has(this.domainEvents)) return;
    registered.add(this.domainEvents);
    const revalidate = new RevalidateWebCacheHandler(this.revalidator, this.jobs);
    for (const name of SLOT_EVENT_NAMES) {
      this.domainEvents.register(name, revalidate, 'post-commit');
    }
  }
}
