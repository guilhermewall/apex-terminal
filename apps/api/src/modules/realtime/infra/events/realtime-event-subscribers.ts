import { realtimeEventTypes } from '@apex/contracts';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { DomainEvents } from '@/core/events/domain-events';
import { PublishRealtimeEventHandler } from '../../domain/application/publish-realtime-event.handler';
import { RealtimePublisher } from '../../domain/realtime-publisher';

/** Instâncias já ligadas: subir duas vezes no mesmo DomainEvents é inofensivo. */
const registered = new WeakSet<DomainEvents>();

/**
 * Liga o SSE aos eventos de domínio pelos nomes do contrato (`reservation.*`, `slot.created`,
 * `slot.removed`), pós-commit: o stream só anuncia o que já foi gravado. Registrar por nome, com
 * o handler lendo um formato estrutural, mantém o tempo real sem depender de reservas e slots.
 */
@Injectable()
export class RealtimeEventSubscribers implements OnModuleInit {
  constructor(
    private readonly domainEvents: DomainEvents,
    private readonly publisher: RealtimePublisher,
  ) {}

  onModuleInit(): void {
    if (registered.has(this.domainEvents)) return;
    registered.add(this.domainEvents);
    const publish = new PublishRealtimeEventHandler(this.publisher);
    for (const name of realtimeEventTypes) {
      this.domainEvents.register(name, publish, 'post-commit');
    }
  }
}
