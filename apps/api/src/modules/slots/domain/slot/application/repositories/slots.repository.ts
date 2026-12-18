import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import type { TimeWindow } from '@/modules/slots/domain/slot/enterprise/entities/value-objects/time-window';

export abstract class SlotsRepository {
  /** Leitura simples, sem trava. */
  abstract findById(id: string): Promise<Slot | null>;
  /**
   * Carrega o slot TRAVANDO a linha até o fim da transação (`SELECT ... FOR UPDATE`). Só pode ser
   * chamado dentro de `TransactionManager.run`. Serializa, por slot, quem decide com base no
   * estado dele: RemoveSlot ("há reserva ativa?" e remoção), CreateReservation ("removido?" e
   * inserção) e as transições de reserva (via loadReservationContext).
   *
   * Ordem de travas, sempre: slot primeiro, depois reservas. Nunca trave uma reserva antes do
   * slot (e leituras de reserva não travam), senão duas transações podem se esperar em ciclo.
   * Quem chegou depois espera o commit do primeiro e então lê o estado já confirmado, por isso
   * qualquer reserva lida ANTES da trava deve ser relida depois dela.
   */
  abstract findByIdForUpdate(id: string): Promise<Slot | null>;
  /**
   * Serializa a criação de slots por recurso: trava a linha do recurso até o fim da transação
   * (sem bloquear quem apenas referencia o recurso). Só dentro de `TransactionManager.run`.
   * Sem isso, dois inserts de janelas sobrepostas esperam um pelo outro na exclusion constraint
   * (R10) e o Postgres aborta um deles com deadlock (40P01), que viraria 500.
   */
  abstract lockResource(resourceId: string): Promise<void>;
  /** Primeiro slot ativo do recurso que sobrepõe a janela. Ignora removidos. */
  abstract findOverlapping(resourceId: string, window: TimeWindow): Promise<Slot | null>;
  /** Lança SlotOverlapError quando o banco recusa (R10, defesa em profundidade). */
  abstract create(slot: Slot): Promise<void>;
  abstract save(slot: Slot): Promise<void>;
}
