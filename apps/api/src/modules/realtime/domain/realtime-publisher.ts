import type { RealtimeEvent } from '@apex/contracts';

/**
 * Porta de saída do tempo real: entrega um evento (só tipo, ids e hora) a quem estiver ouvindo.
 * Síncrona e sem falha visível: quem publica (handler pós-commit) não espera nem trata o envio.
 */
export abstract class RealtimePublisher {
  abstract publish(event: RealtimeEvent): void;
}
