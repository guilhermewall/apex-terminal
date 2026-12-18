import type { DomainEvent } from './domain-event';
import type { DomainEventHandler } from './domain-events';

/**
 * Porta para trabalho de rede pós-commit (e-mail, webhook) que não pode atrasar a resposta HTTP.
 * `run` devolve na hora; quem implementa registra a falha (só com o rótulo, sem dado pessoal) e
 * guarda o pendente para `drain()`, usado no desligamento e nos testes.
 */
export abstract class BackgroundJobs {
  abstract run(label: string, job: () => Promise<void>): void;
  abstract drain(): Promise<void>;
}

/**
 * Embrulha um handler pós-commit para rodar em segundo plano: o despacho do evento termina assim
 * que o trabalho é entregue a `BackgroundJobs`, e a falha vira log do adaptador.
 */
export class BackgroundEventHandler<
  E extends DomainEvent = DomainEvent,
> implements DomainEventHandler<E> {
  constructor(
    private readonly label: string,
    private readonly inner: DomainEventHandler<E>,
    private readonly jobs: BackgroundJobs,
  ) {}

  async handle(event: E): Promise<void> {
    this.jobs.run(this.label, () => this.inner.handle(event));
  }
}
