import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import type { TimeWindow } from '@/modules/slots/domain/slot/enterprise/entities/value-objects/time-window';

export abstract class SlotsRepository {
  /**
   * Dentro de `TransactionManager.run`, a implementação persistente TRAVA a linha do slot
   * (`SELECT ... FOR UPDATE`) antes de ler. Isso serializa, por slot, as transações que o leem
   * (RemoveSlot: "há reserva ativa?" + remoção; CreateReservation: "slot removido?" + criação), de
   * modo que nenhuma reserva entra entre a checagem e a remoção. Fora de transação é só leitura.
   */
  abstract findById(id: string): Promise<Slot | null>;
  /** Primeiro slot ativo do recurso que sobrepõe a janela. Ignora removidos. */
  abstract findOverlapping(resourceId: string, window: TimeWindow): Promise<Slot | null>;
  /** Lança SlotOverlapError quando o banco recusa (R10, defesa em profundidade). */
  abstract create(slot: Slot): Promise<void>;
  abstract save(slot: Slot): Promise<void>;
}
