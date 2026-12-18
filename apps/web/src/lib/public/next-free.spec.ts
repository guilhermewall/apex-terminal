import { describe, expect, it } from 'vitest';
import type { PublicAvailability, PublicResourceCard } from './availability';
import { nextFreeCard } from './next-free';

const resource = (over: Partial<PublicResourceCard['resource']> = {}) => ({
  id: 'r-aurora',
  slug: 'sala-vip-aurora',
  name: 'Sala VIP Aurora',
  type: 'VIP_LOUNGE' as const,
  capacity: 12,
  capacityLabel: null,
  location: 'Terminal E, piso 2',
  description: '',
  amenities: [],
  coverImage: '/x.webp',
  gallery: [],
  ...over,
});

const availability = (
  res: PublicResourceCard['resource'],
  nextFree: PublicAvailability['nextFree'],
): PublicAvailability => ({
  groups: [
    {
      key: 'VIP',
      resources: [
        {
          resource: res,
          photo: { src: null, alt: res.name },
          overCapacity: false,
          times: [],
          nextDay: null,
        },
      ],
    },
  ],
  nextFree,
  fetchedAt: '2026-12-17T15:00:00.000Z',
});

// Qui, 17 dez de 2026, 13:00 às 14:00 em São Paulo.
const NEXT = {
  slotId: 's1',
  resourceId: 'r-aurora',
  startsAt: '2026-12-17T16:00:00.000Z',
  endsAt: '2026-12-17T17:00:00.000Z',
  date: '2026-12-17',
  time: '13:00',
  endTime: '14:00',
} as const;

describe('nextFreeCard', () => {
  it('monta o cartão do protótipo (Home.dc.html:72-84): recurso, horário, dia e capacidade', () => {
    expect(nextFreeCard(availability(resource(), NEXT), 2)).toEqual({
      href: '/resources/sala-vip-aurora?data=2026-12-17&pessoas=2',
      resourceName: 'Sala VIP Aurora',
      start: '13:00',
      end: '14:00',
      day: 'Qui, 17 dez',
      capacity: 'Até 12 pessoas',
      ariaLabel:
        'Próximo horário livre: Sala VIP Aurora, qui, 17 dez, 13:00 às 14:00, até 12 pessoas',
    });
  });

  it('hangar mostra o rótulo de capacidade ("1 aeronave")', () => {
    const hangar = resource({
      name: 'Hangar 3',
      type: 'HANGAR',
      capacity: null,
      capacityLabel: '1 aeronave',
    });
    const card = nextFreeCard(availability(hangar, NEXT), 4);
    expect(card?.capacity).toBe('1 aeronave');
    expect(card?.ariaLabel).toBe(
      'Próximo horário livre: Hangar 3, qui, 17 dez, 13:00 às 14:00, 1 aeronave',
    );
  });

  it('serviço não conta pessoas: sem capacidade', () => {
    const fuel = resource({ name: 'Abastecimento Jet A-1', type: 'FUEL', capacity: null });
    const card = nextFreeCard(availability(fuel, NEXT), 2);
    expect(card?.capacity).toBeNull();
    expect(card?.ariaLabel).toBe(
      'Próximo horário livre: Abastecimento Jet A-1, qui, 17 dez, 13:00 às 14:00',
    );
  });

  it('sem próximo livre, ou recurso fora dos grupos, null', () => {
    expect(nextFreeCard(availability(resource(), null), 2)).toBeNull();
    expect(nextFreeCard(availability(resource({ id: 'outro' }), NEXT), 2)).toBeNull();
  });
});
