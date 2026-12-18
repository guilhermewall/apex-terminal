import { InMemoryReservationDetailsReader } from '@test/in-memory/in-memory-reservation-details.reader';
import { InMemoryReservationHistoryRepository } from '@test/in-memory/in-memory-reservation-history.repository';
import { makeReadSideWorld } from './read-side-world';

export const USER_NAMES = new Map([
  ['user-1', 'Ana Agente'],
  ['agent-1', 'Beto Agente'],
  ['system', 'Sistema'],
]);

/** Cenário de leitura de reservas: junta o mundo de slots com os leitores de reservas. */
export function makeReservationsReadWorld() {
  const w = makeReadSideWorld();
  const details = new InMemoryReservationDetailsReader(
    w.reservations,
    w.slots,
    w.resources,
    USER_NAMES,
  );
  const history = new InMemoryReservationHistoryRepository(USER_NAMES);
  return { ...w, details, history };
}
