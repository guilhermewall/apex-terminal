import { DomainEvents } from '@/core/events/domain-events';
import type { UniqueEntityId } from '@/core/entities/unique-entity-id';
import type { Reservation } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation';
import type { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import { makeReservation, type ReservationProps } from '@test/factories/make-reservation';
import { makeResource } from '@test/factories/make-resource';
import { makeSlot, makeWindow, type SlotProps } from '@test/factories/make-slot';
import { FakeDateProvider } from '@test/fakes/fake-date-provider';
import { InMemoryReservationsRepository } from '@test/in-memory/in-memory-reservations.repository';
import { InMemoryResourcesRepository } from '@test/in-memory/in-memory-resources.repository';
import { InMemorySlotsRepository } from '@test/in-memory/in-memory-slots.repository';

/** Cenário dos specs de leitura: repositórios em memória e atalhos para popular dados. */
export function makeReadSideWorld() {
  const domainEvents = new DomainEvents();
  const dates = new FakeDateProvider(); // 2026-12-17T12:00:00Z
  const slots = new InMemorySlotsRepository(domainEvents);
  const resources = new InMemoryResourcesRepository();
  const reservations = new InMemoryReservationsRepository(domainEvents);

  function addResource(override: Parameters<typeof makeResource>[0] = {}): Resource {
    const resource = makeResource(override);
    resources.items.push(resource);
    return resource;
  }

  function addSlot(
    resourceId: UniqueEntityId,
    startsAt: string,
    endsAt: string,
    override: Partial<SlotProps> = {},
  ): Slot {
    const slot = makeSlot({
      resourceId,
      window: makeWindow(new Date(startsAt), new Date(endsAt)),
      ...override,
    });
    slots.items.push(slot);
    return slot;
  }

  function addReservation(
    slotId: UniqueEntityId,
    override: Partial<ReservationProps> = {},
  ): Reservation {
    const reservation = makeReservation({ slotId: slotId.toString(), ...override });
    reservations.items.push(reservation);
    return reservation;
  }

  return {
    domainEvents,
    dates,
    slots,
    resources,
    reservations,
    addResource,
    addSlot,
    addReservation,
  };
}
