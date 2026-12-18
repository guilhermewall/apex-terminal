import type { ReservationResponse } from '@apex/contracts';

/** Reserva do protótipo (Detail.dc.html): APX-9F1A, Gate E2, 14:30 às 15:00 de 17 dez em São Paulo. Só testes. */
export const RESERVATION: ReservationResponse = {
  id: '9f1a0000-0000-4000-8000-000000000001',
  code: 'APX-9F1A',
  status: 'PENDING',
  isExpired: false,
  partySize: 3,
  notes: 'Chegada prevista 14:15.',
  passenger: {
    fullName: 'Beatriz Nogueira',
    document: '***.456.789-**',
    email: 'beatriz@nogueira.aero',
    aircraftRegistration: 'PR-BNG',
  },
  // 14:30 às 15:00 de quinta, 17 dez, em São Paulo.
  slot: {
    id: 's-1',
    resourceId: 'r-e2',
    startsAt: '2026-12-17T17:30:00.000Z',
    endsAt: '2026-12-17T18:00:00.000Z',
  },
  resource: {
    id: 'r-e2',
    slug: 'gate-e2',
    name: 'Gate E2',
    type: 'GATE',
    capacity: 16,
    capacityLabel: null,
    location: 'Terminal E',
    description: '',
    amenities: [],
    coverImage: '/resources/gate-e2.jpg',
    gallery: [],
  },
  createdBy: { id: 'u-ma', name: 'Marina Alves' },
  cancellationReason: null,
  createdAt: '2026-12-16T21:02:00.000Z',
  updatedAt: '2026-12-16T21:02:00.000Z',
  confirmedAt: null,
  checkedInAt: null,
  completedAt: null,
  cancelledAt: null,
};
