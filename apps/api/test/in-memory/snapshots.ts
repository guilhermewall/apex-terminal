import type { Reservation } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import type { InMemoryReservationsRepository } from './in-memory-reservations.repository';
import type { InMemorySlotsRepository } from './in-memory-slots.repository';

/**
 * Leitores em memória compõem os repositórios existentes em vez de duplicar armazenamento.
 * Passar por findById devolve as cópias isoladas, como uma consulta a um banco faria.
 */
export async function slotsSnapshot(repo: InMemorySlotsRepository): Promise<Slot[]> {
  const found = await Promise.all(repo.items.map((s) => repo.findById(s.id.toString())));
  return found.filter((s): s is Slot => s !== null);
}

export async function reservationsSnapshot(
  repo: InMemoryReservationsRepository,
): Promise<Reservation[]> {
  const found = await Promise.all(repo.items.map((r) => repo.findById(r.id.toString())));
  return found.filter((r): r is Reservation => r !== null);
}

export const OCCUPYING_STATUSES = ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'] as const;
