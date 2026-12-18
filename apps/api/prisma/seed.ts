/**
 * Seed de RESET do Apex Terminal: apaga os dados de domínio e recria tudo relativo a `now`
 * (usuários, os 13 recursos, slots de D-2 a D+7 e reservas de demonstração). Rodar de novo
 * sempre deixa o banco num estado demonstrável, com os mesmos ids.
 *
 * As reservas são construídas pelo agregado `Reservation` (as mesmas regras da API) e o
 * histórico sai dos eventos de domínio pelo mesmo handler da API: o dado é válido por construção
 * (R1, R2, janelas de check-in, causa do cancelamento) e as constraints do banco são o segundo cinto.
 *
 * Uso: `pnpm db:seed`. Em produção exige SEED_CONFIRM=apex-reset (ver seed-guard.ts).
 */
import { PrismaClient } from '@prisma/client';
import { type Either } from '@/core/either';
import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import { addDays, saoPauloDateOf } from '@/core/time/sao-paulo-day';
import { BcryptHasher } from '@/infra/http/cryptography/bcrypt-hasher';
import { User } from '@/modules/identity/domain/user/enterprise/entities/user';
import { PrismaUserMapper } from '@/modules/identity/infra/database/mappers/prisma-user.mapper';
import type {
  HistoryEntry,
  NewHistoryEntry,
} from '@/modules/reservations/domain/reservation/application/repositories/reservation-history.repository';
import { ReservationHistoryRepository } from '@/modules/reservations/domain/reservation/application/repositories/reservation-history.repository';
import { RecordStatusHistoryHandler } from '@/modules/reservations/domain/reservation/application/subscribers/record-status-history.handler';
import { Passenger } from '@/modules/reservations/domain/reservation/enterprise/entities/passenger';
import { Reservation } from '@/modules/reservations/domain/reservation/enterprise/entities/reservation';
import { Document } from '@/modules/reservations/domain/reservation/enterprise/entities/value-objects/document';
import { Email } from '@/modules/reservations/domain/reservation/enterprise/entities/value-objects/email';
import { PartySize } from '@/modules/reservations/domain/reservation/enterprise/entities/value-objects/party-size';
import { ReservationCode } from '@/modules/reservations/domain/reservation/enterprise/entities/value-objects/reservation-code';
import type { ReservationStatusChangedEvent } from '@/modules/reservations/domain/reservation/enterprise/events/reservation-status-changed.event';
import { PrismaReservationMapper } from '@/modules/reservations/infra/database/mappers/prisma-reservation.mapper';
import { Resource } from '@/modules/slots/domain/slot/enterprise/entities/resource';
import { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import { TimeWindow } from '@/modules/slots/domain/slot/enterprise/entities/value-objects/time-window';
import { PrismaResourceMapper } from '@/modules/slots/infra/database/mappers/prisma-resource.mapper';
import { PrismaSlotMapper } from '@/modules/slots/infra/database/mappers/prisma-slot.mapper';
import { deterministicUuid } from './seed-data/ids';
import { SEED_RESOURCES } from './seed-data/resources';
import { buildScenarios, type ReservationScenario } from './seed-data/scenarios';
import { buildSlots, type SeedSlot } from './seed-data/slots';
import { SEED_PASSWORD, SEED_USERS, userByKey } from './seed-data/users';
import { assertSeedAllowed } from './seed-guard';

export { assertSeedAllowed, SEED_CONFIRM_VALUE } from './seed-guard';

export interface SeedSummary {
  users: number;
  resources: number;
  slots: number;
  reservations: number;
  history: number;
}

/** Tabelas de domínio, na ordem de dependência (o CASCADE cobre qualquer dependente esquecido). */
const TRUNCATE_SQL = `TRUNCATE TABLE "ReservationStatusChange", "Reservation", "Slot", "Resource", "RefreshToken", "IdempotencyKey", "User" RESTART IDENTITY CASCADE`;

/** Usuários e slots nascem antes de qualquer reserva (a mais antiga é criada em D-5), com folga. */
const SLOT_CREATED_DAYS_BEFORE = 7;

function unwrap<T>(result: Either<{ message: string }, T>, context: string): T {
  if (result.isLeft()) throw new Error(`Seed inválido (${context}): ${result.value.message}`);
  return result.value;
}

/** Recebe as entradas do handler de histórico da API em vez de gravá-las. */
class CollectingHistory extends ReservationHistoryRepository {
  readonly entries: NewHistoryEntry[] = [];

  append(entry: NewHistoryEntry): Promise<void> {
    this.entries.push(entry);
    return Promise.resolve();
  }

  listByReservation(): Promise<HistoryEntry[]> {
    return Promise.reject(new Error('Não usado pelo seed.'));
  }
}

async function buildReservation(
  scenario: ReservationScenario,
  slot: SeedSlot,
  history: CollectingHistory,
): Promise<Reservation> {
  const context = scenario.code;
  const passenger = unwrap(
    Passenger.create({
      fullName: scenario.passenger.fullName,
      document: unwrap(Document.create(scenario.passenger.document), context),
      email: unwrap(Email.create(scenario.passenger.email), context),
      aircraftRegistration: scenario.passenger.aircraftRegistration ?? null,
    }),
    context,
  );
  const reservation = Reservation.create(
    {
      code: unwrap(ReservationCode.create(scenario.code), context),
      slotId: slot.id,
      passenger,
      partySize:
        scenario.partySize === null ? null : unwrap(PartySize.create(scenario.partySize), context),
      notes: scenario.notes ?? null,
      createdBy: userByKey(scenario.createdBy).id,
    },
    scenario.createdAt,
    new UniqueEntityId(deterministicUuid(`reservation:${scenario.code}`)),
  );

  const actorOf = (key: Parameters<typeof userByKey>[0]) => ({
    userId: userByKey(key).id,
    role: userByKey(key).role,
  });
  for (const step of scenario.steps) {
    switch (step.kind) {
      case 'confirm':
        unwrap(reservation.confirm(actorOf(step.by), step.at, slot.startsAt), context);
        break;
      case 'checkIn':
        unwrap(reservation.checkIn(actorOf(step.by), step.at, slot), context);
        break;
      case 'complete':
        unwrap(reservation.complete(actorOf(step.by), step.at, slot.startsAt), context);
        break;
      case 'cancel':
        unwrap(reservation.cancel(actorOf(step.by), step.at, slot.startsAt, step.reason), context);
        break;
      case 'conflict':
        unwrap(reservation.cancelDueToConflict(step.winnerCode, step.at), context);
        break;
    }
  }

  // O mesmo handler da API traduz cada evento em uma linha do histórico.
  const recorder = new RecordStatusHistoryHandler(history);
  for (const event of reservation.domainEvents) {
    await recorder.handle(event as ReservationStatusChangedEvent);
  }
  reservation.clearEvents();
  return reservation;
}

/**
 * Trunca e recria. `now` torna o resultado determinístico nos testes; `env` existe para o teste
 * da trava de produção (o padrão é o ambiente real).
 */
export async function seed(
  prisma: PrismaClient,
  now: Date = new Date(),
  env: Record<string, string | undefined> = process.env,
): Promise<SeedSummary> {
  assertSeedAllowed(env);

  const today = saoPauloDateOf(now);
  const admin = userByKey('admin');
  const slotsCreatedAt = new Date(`${addDays(today, -SLOT_CREATED_DAYS_BEFORE)}T12:00:00.000Z`);

  // O hash (bcrypt, custo 10) é calculado fora da transação: é a parte lenta.
  const hasher = new BcryptHasher();
  const users = await Promise.all(
    SEED_USERS.map(async (u) =>
      User.restore(
        {
          name: u.name,
          email: u.email.toLowerCase(),
          passwordHash: await hasher.hash(SEED_PASSWORD),
          role: u.role,
          googleId: null,
          createdAt: slotsCreatedAt,
        },
        new UniqueEntityId(u.id),
      ),
    ),
  );

  const resources = SEED_RESOURCES.map((r) =>
    Resource.restore(
      {
        slug: r.slug,
        name: r.name,
        type: r.type,
        capacity: r.capacity,
        capacityLabel: r.capacityLabel,
        location: r.location,
        description: r.description,
        amenities: r.amenities,
        coverImage: r.coverImage,
        gallery: r.gallery,
      },
      new UniqueEntityId(r.id),
    ),
  );
  const resourceIdBySlug = new Map(SEED_RESOURCES.map((r) => [r.slug, r.id]));

  const scenarios = buildScenarios(now, today);
  const seedSlots = buildSlots(SEED_RESOURCES, today, scenarios.extraSlots);
  const slots = seedSlots.map((s) => {
    const resourceId = resourceIdBySlug.get(s.resourceSlug);
    if (!resourceId) throw new Error(`Recurso de seed desconhecido: ${s.resourceSlug}`);
    return Slot.restore(
      {
        resourceId: new UniqueEntityId(resourceId),
        window: unwrap(TimeWindow.create(s.startsAt, s.endsAt), `slot ${s.id}`),
        createdBy: admin.id,
        deletedAt: null,
        createdAt: slotsCreatedAt,
      },
      new UniqueEntityId(s.id),
    );
  });

  const history = new CollectingHistory();
  const slotByKey = new Map(seedSlots.map((s) => [`${s.resourceSlug}|${s.startsAt.getTime()}`, s]));
  const reservations: Reservation[] = [];
  for (const scenario of scenarios.reservations) {
    const slot = slotByKey.get(`${scenario.resourceSlug}|${scenario.startsAt.getTime()}`);
    if (!slot) {
      throw new Error(
        `Seed inválido (${scenario.code}): não há slot de ${scenario.resourceSlug} em ${scenario.startsAt.toISOString()}.`,
      );
    }
    reservations.push(await buildReservation(scenario, slot, history));
  }

  const historyRows = history.entries.map((entry, index) => ({
    id: deterministicUuid(`history:${entry.reservationId}:${index}`),
    reservationId: entry.reservationId,
    fromStatus: entry.fromStatus,
    toStatus: entry.toStatus,
    actorId: entry.actorId,
    actorKind: entry.actorKind,
    reason: entry.reason,
    occurredAt: entry.occurredAt,
  }));

  await prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe(TRUNCATE_SQL);
      await tx.user.createMany({ data: users.map((u) => PrismaUserMapper.toPrisma(u)) });
      await tx.resource.createMany({
        data: resources.map((r) => PrismaResourceMapper.toPrisma(r)),
      });
      await tx.slot.createMany({ data: slots.map((s) => PrismaSlotMapper.toPrisma(s)) });
      await tx.reservation.createMany({
        data: reservations.map((r) => PrismaReservationMapper.toPrisma(r)),
      });
      await tx.reservationStatusChange.createMany({ data: historyRows });
    },
    { timeout: 60_000, maxWait: 10_000 },
  );

  return {
    users: users.length,
    resources: resources.length,
    slots: slots.length,
    reservations: reservations.length,
    history: historyRows.length,
  };
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const summary = await seed(prisma);
    console.log(
      `Seed concluído: ${summary.users} usuários, ${summary.resources} recursos, ${summary.slots} slots, ${summary.reservations} reservas, ${summary.history} registros de histórico.`,
    );
    console.log(`Senha de todos os usuários: ${SEED_PASSWORD}`);
  } finally {
    await prisma.$disconnect();
  }
}

// Só roda como script (`prisma db seed`); importar o módulo nos testes não executa nada.
if (typeof require !== 'undefined' && require.main === module) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
