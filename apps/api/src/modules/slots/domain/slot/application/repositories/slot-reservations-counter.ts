/** Porta de consulta: slots não conhece o agregado de reservas, só quantas estão ativas. */
export abstract class SlotReservationsCounter {
  abstract countNonCancelled(slotId: string): Promise<number>;
}
