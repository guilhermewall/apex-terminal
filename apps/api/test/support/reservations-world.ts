import { DomainEvents } from '@/core/events/domain-events';
import type { Actor } from '@/core/types/actor';
import type { Reservation } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation';
import type { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import { makeResource } from '@test/factories/make-resource';
import { makeSlot } from '@test/factories/make-slot';
import { FakeDateProvider } from '@test/fakes/fake-date-provider';
import { InMemoryReservationsRepository } from '@test/in-memory/in-memory-reservations.repository';
import { InMemoryResourcesRepository } from '@test/in-memory/in-memory-resources.repository';
import { InMemorySlotsRepository } from '@test/in-memory/in-memory-slots.repository';
import { InMemoryTransactionManager } from '@test/in-memory/in-memory-transaction-manager';

export const agent: Actor = { userId: 'agent-1', role: 'AGENT' };
export const admin: Actor = { userId: 'admin-1', role: 'ADMIN' };
export const viewer: Actor = { userId: 'viewer-1', role: 'VIEWER' };

/** Cenário padrão dos specs de reservas: um recurso, um slot (29h à frente) e tudo em memória. */
export function makeReservationsWorld(resourceOverride: Parameters<typeof makeResource>[0] = {}) {
  const domainEvents = new DomainEvents();
  const dates = new FakeDateProvider();
  const slots = new InMemorySlotsRepository(domainEvents);
  const resources = new InMemoryResourcesRepository();
  const reservations = new InMemoryReservationsRepository(domainEvents);
  const transactions = new InMemoryTransactionManager();

  const resource: Resource = makeResource(resourceOverride);
  resources.items.push(resource);
  const slot: Slot = makeSlot({ resourceId: resource.id });
  slots.items.push(slot);

  /** Registra espiões que contam eventos por fase. */
  function spy(eventName: string) {
    const calls = { pre: 0, post: 0 };
    domainEvents.register(eventName, { handle: async () => void (calls.pre += 1) }, 'pre-commit');
    domainEvents.register(eventName, { handle: async () => void (calls.post += 1) }, 'post-commit');
    return calls;
  }

  /** Relê do repositório: com cópias, só o que foi salvo é visível. */
  async function stored(r: Reservation) {
    const found = await reservations.findById(r.id.toString());
    if (!found) throw new Error('reserva não persistida');
    return found;
  }

  return {
    stored,
    domainEvents,
    dates,
    slots,
    resources,
    reservations,
    transactions,
    resource,
    slot,
    spy,
  };
}
