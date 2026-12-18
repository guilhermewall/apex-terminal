import type { RealtimeEvent } from '@apex/contracts';

/**
 * Porta de saída do tempo real: entrega um evento (só tipo, ids e hora) a quem estiver ouvindo.
 * Síncrona: quem publica (handler pós-commit) não espera o envio, e a falha de um stream não
 * chega a quem publica. Só um evento fora do contrato lança (o DomainEvents pós-commit loga).
 */
export abstract class RealtimePublisher {
  abstract publish(event: RealtimeEvent): void;
}
