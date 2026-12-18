import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient, Resource, Slot, User } from '@prisma/client';

/** Atalhos que gravam direto no banco (sem passar pelos repositórios sob teste). */

export function seedUser(
  prisma: PrismaClient,
  over: Partial<Prisma.UserUncheckedCreateInput> = {},
): Promise<User> {
  const id = randomUUID();
  return prisma.user.create({
    data: {
      id,
      name: 'Admin Apex',
      email: `${id}@apex.dev`,
      passwordHash: 'hash',
      role: 'ADMIN',
      ...over,
    },
  });
}

export function seedResource(
  prisma: PrismaClient,
  over: Partial<Prisma.ResourceUncheckedCreateInput> = {},
): Promise<Resource> {
  const slug = over.slug ?? `recurso-${randomUUID().slice(0, 8)}`;
  return prisma.resource.create({
    data: {
      slug,
      name: slug,
      type: 'VIP_LOUNGE',
      capacity: null,
      capacityLabel: null,
      location: 'Terminal',
      description: 'Descrição',
      amenities: ['Wi-Fi'],
      coverImage: '/cover.jpg',
      gallery: ['/g1.jpg'],
      ...over,
    },
  });
}

export function seedSlot(
  prisma: PrismaClient,
  resourceId: string,
  createdById: string,
  startsAt: string,
  endsAt: string,
  deletedAt: Date | null = null,
): Promise<Slot> {
  return prisma.slot.create({
    data: {
      resourceId,
      createdById,
      startsAt: new Date(startsAt),
      endsAt: new Date(endsAt),
      deletedAt,
    },
  });
}

let codeSeq = 0;
/** Código no formato do domínio (APX- + 4 caracteres sem ambiguidade), único por chamada. */
export function nextCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  codeSeq += 1;
  let n = codeSeq;
  let tail = '';
  for (let i = 0; i < 4; i += 1) {
    tail = alphabet[n % alphabet.length] + tail;
    n = Math.floor(n / alphabet.length);
  }
  return `APX-${tail}`;
}

export function seedReservation(
  prisma: PrismaClient,
  slotId: string,
  createdById: string,
  over: Partial<Prisma.ReservationUncheckedCreateInput> = {},
) {
  return prisma.reservation.create({
    data: {
      code: nextCode(),
      slotId,
      status: 'PENDING',
      passengerName: 'Maria Souza',
      passengerDocument: '52998224725',
      passengerEmail: 'maria@example.com',
      createdById,
      ...over,
    },
  });
}
