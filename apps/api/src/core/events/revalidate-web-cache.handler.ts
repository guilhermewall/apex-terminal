import type { BackgroundJobs } from './background-jobs';
import type { DomainEvent } from './domain-event';
import type { DomainEventHandler } from './domain-events';
import type { WebCacheRevalidator } from './web-cache-revalidator';

/**
 * Pós-commit, em todo `reservation.*`, `slot.created` e `slot.removed`: a vitrine pública mostra
 * a disponibilidade dos slots, então qualquer mudança invalida a tag `slots`. A chamada de rede
 * vai para `BackgroundJobs` e nunca atrasa a resposta; o adaptador agrupa rajadas. Fica no core
 * porque serve a reservas e a slots.
 */
export class RevalidateWebCacheHandler implements DomainEventHandler {
  constructor(
    private readonly revalidator: WebCacheRevalidator,
    private readonly jobs: BackgroundJobs,
  ) {}

  async handle(_event: DomainEvent): Promise<void> {
    this.jobs.run('revalidate-web-cache', () => this.revalidator.revalidate(['slots']));
  }
}
