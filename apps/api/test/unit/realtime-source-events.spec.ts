import { describe, expectTypeOf, it } from 'vitest';
import type { RealtimeSourceEvent } from '@/modules/realtime/domain/application/publish-realtime-event.handler';
import type { ReservationStatusChangedEvent } from '@/modules/reservations/domain/reservation/enterprise/events/reservation-status-changed.event';
import type { SlotCreated } from '@/modules/slots/domain/slot/enterprise/events/slot-created.event';
import type { SlotRemoved } from '@/modules/slots/domain/slot/enterprise/events/slot-removed.event';

/**
 * O tempo real registra o handler por nome e lê um formato estrutural, sem importar reservas nem
 * slots. Este spec fica fora de `src/modules` (a regra de dependência entre módulos vale também
 * para specs) e quebra o typecheck se um evento de origem renomear `slotId` ou `reservationId`.
 */
describe('eventos de origem do tempo real', () => {
  it('eventos de reserva têm o formato que o PublishRealtimeEventHandler lê', () => {
    expectTypeOf<ReservationStatusChangedEvent>().toMatchTypeOf<RealtimeSourceEvent>();
    expectTypeOf<ReservationStatusChangedEvent['reservationId']>().toEqualTypeOf<string>();
  });

  it('eventos de slot têm o formato que o PublishRealtimeEventHandler lê', () => {
    expectTypeOf<SlotCreated>().toMatchTypeOf<RealtimeSourceEvent>();
    expectTypeOf<SlotRemoved>().toMatchTypeOf<RealtimeSourceEvent>();
  });
});
