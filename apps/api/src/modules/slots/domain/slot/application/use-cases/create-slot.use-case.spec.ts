import { beforeEach, describe, expect, it } from 'vitest';
import { DomainEvents } from '@/core/events/domain-events';
import type { Actor } from '@/core/types/actor';
import { makeResource } from '@test/factories/make-resource';
import { makeSlot, makeWindow } from '@test/factories/make-slot';
import { FakeDateProvider } from '@test/fakes/fake-date-provider';
import { InMemoryResourcesRepository } from '@test/in-memory/in-memory-resources.repository';
import { InMemorySlotsRepository } from '@test/in-memory/in-memory-slots.repository';
import { InMemoryTransactionManager } from '@test/in-memory/in-memory-transaction-manager';
import { TrackingTransactionManager } from '@test/in-memory/tracking-transaction-manager';
import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import { SlotsRepository } from '../repositories/slots.repository';
import { SlotOverlapError } from './errors/slot-overlap.error';
import { CreateSlotUseCase } from './create-slot.use-case';

const admin: Actor = { userId: 'admin-1', role: 'ADMIN' };
const agent: Actor = { userId: 'agent-1', role: 'AGENT' };

describe('CreateSlotUseCase', () => {
  let resources: InMemoryResourcesRepository;
  let slots: InMemorySlotsRepository;
  let domainEvents: DomainEvents;
  let dates: FakeDateProvider;
  let sut: CreateSlotUseCase;

  beforeEach(() => {
    domainEvents = new DomainEvents();
    resources = new InMemoryResourcesRepository();
    slots = new InMemorySlotsRepository(domainEvents);
    dates = new FakeDateProvider();
    sut = new CreateSlotUseCase(
      resources,
      slots,
      new InMemoryTransactionManager(),
      domainEvents,
      dates,
    );
  });

  it('AGENT recebe ForbiddenActionError', async () => {
    const hangar = makeResource();
    resources.items.push(hangar);

    const result = await sut.execute({
      actor: agent,
      resourceId: hangar.id.toString(),
      startsAt: new Date('2026-12-18T17:00:00Z'),
      endsAt: new Date('2026-12-18T19:00:00Z'),
    });

    expect(result.isLeft()).toBe(true);
    expect(result.value).toMatchObject({ code: 'FORBIDDEN_ACTION' });
    expect(slots.items).toHaveLength(0);
  });

  it('recusa recurso inexistente', async () => {
    const result = await sut.execute({
      actor: admin,
      resourceId: 'nao-existe',
      startsAt: new Date('2026-12-18T17:00:00Z'),
      endsAt: new Date('2026-12-18T19:00:00Z'),
    });

    expect(result.value).toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
  });

  it('recusa janela inválida', async () => {
    const hangar = makeResource();
    resources.items.push(hangar);

    const result = await sut.execute({
      actor: admin,
      resourceId: hangar.id.toString(),
      startsAt: new Date('2026-12-18T19:00:00Z'),
      endsAt: new Date('2026-12-18T17:00:00Z'),
    });

    expect(result.value).toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('recusa slot que começa no passado ou agora, sem gravar (SLOT_IN_PAST)', async () => {
    const hangar = makeResource();
    resources.items.push(hangar);
    const now = dates.now();

    for (const startsAt of [new Date(now.getTime() - 60_000), now]) {
      const result = await sut.execute({
        actor: admin,
        resourceId: hangar.id.toString(),
        startsAt,
        endsAt: new Date(now.getTime() + 2 * 3_600_000),
      });

      expect(result.isLeft()).toBe(true);
      expect(result.value).toMatchObject({
        code: 'SLOT_IN_PAST',
        message: 'Não é possível criar um slot no passado.',
      });
    }
    expect(slots.items).toHaveLength(0);
  });

  it('aceita slot que começa 1 ms depois de agora', async () => {
    const hangar = makeResource();
    resources.items.push(hangar);
    const now = dates.now();

    const result = await sut.execute({
      actor: admin,
      resourceId: hangar.id.toString(),
      startsAt: new Date(now.getTime() + 1),
      endsAt: new Date(now.getTime() + 3_600_000),
    });

    expect(result.isRight()).toBe(true);
  });

  it('recusa sobreposição no mesmo recurso com mensagem nomeando o recurso e horários', async () => {
    const hangar = makeResource({ name: 'Hangar 3' });
    resources.items.push(hangar);
    // 17:00Z–19:00Z = 14:00–16:00 em São Paulo
    slots.items.push(
      makeSlot({
        resourceId: hangar.id,
        window: makeWindow(new Date('2026-12-18T17:00:00Z'), new Date('2026-12-18T19:00:00Z')),
      }),
    );

    const result = await sut.execute({
      actor: admin,
      resourceId: hangar.id.toString(),
      startsAt: new Date('2026-12-18T18:00:00Z'), // 15:00
      endsAt: new Date('2026-12-18T20:00:00Z'), // 17:00
    });

    expect(result.isLeft()).toBe(true);
    expect(result.value).toMatchObject({
      code: 'SLOT_OVERLAP',
      message: 'O Hangar 3 já tem um slot das 14:00 às 16:00 que sobrepõe este horário.',
    });
    expect(slots.items).toHaveLength(1);
  });

  it('permite slot adjacente (fim = início do outro)', async () => {
    const hangar = makeResource();
    resources.items.push(hangar);
    slots.items.push(
      makeSlot({
        resourceId: hangar.id,
        window: makeWindow(new Date('2026-12-18T17:00:00Z'), new Date('2026-12-18T19:00:00Z')),
      }),
    );

    const result = await sut.execute({
      actor: admin,
      resourceId: hangar.id.toString(),
      startsAt: new Date('2026-12-18T19:00:00Z'),
      endsAt: new Date('2026-12-18T20:00:00Z'),
    });

    expect(result.isRight()).toBe(true);
  });

  it('permite mesmo horário em recurso diferente', async () => {
    const hangar = makeResource();
    const gate = makeResource({ slug: 'portao-1', name: 'Portão 1', type: 'GATE', capacity: 10 });
    resources.items.push(hangar, gate);
    slots.items.push(
      makeSlot({
        resourceId: hangar.id,
        window: makeWindow(new Date('2026-12-18T17:00:00Z'), new Date('2026-12-18T19:00:00Z')),
      }),
    );

    const result = await sut.execute({
      actor: admin,
      resourceId: gate.id.toString(),
      startsAt: new Date('2026-12-18T17:00:00Z'),
      endsAt: new Date('2026-12-18T19:00:00Z'),
    });

    expect(result.isRight()).toBe(true);
    expect(slots.items).toHaveLength(2);
  });

  it('registra SlotCreated e despacha pre e post-commit', async () => {
    const hangar = makeResource();
    resources.items.push(hangar);
    const seen: string[] = [];
    domainEvents.register(
      'slot.created',
      { handle: async () => void seen.push('pre') },
      'pre-commit',
    );
    domainEvents.register(
      'slot.created',
      { handle: async () => void seen.push('post') },
      'post-commit',
    );

    const result = await sut.execute({
      actor: admin,
      resourceId: hangar.id.toString(),
      startsAt: new Date('2026-12-18T17:00:00Z'),
      endsAt: new Date('2026-12-18T19:00:00Z'),
    });

    expect(result.isRight()).toBe(true);
    if (result.isRight()) {
      const { slot } = result.value;
      expect(slot.createdAt).toEqual(dates.now());
      expect(slot.deletedAt).toBeNull();
      expect(slot.createdBy).toBe('admin-1');
    }
    expect(seen).toEqual(['pre', 'post']);
  });

  it('Slot.create registra SlotCreated com id do slot e do recurso', () => {
    const resourceId = new UniqueEntityId();
    const slot = Slot.create(
      {
        resourceId,
        window: makeWindow(new Date('2026-12-18T17:00:00Z'), new Date('2026-12-18T19:00:00Z')),
        createdBy: 'admin-1',
      },
      dates.now(),
    );

    expect(slot.domainEvents.map((e) => e.name)).toEqual(['slot.created']);
    expect(slot.domainEvents[0]?.aggregateId().equals(slot.id)).toBe(true);
  });

  it('autorização vem antes de tudo: AGENT com recurso inexistente e janela invertida recebe FORBIDDEN_ACTION', async () => {
    const result = await sut.execute({
      actor: agent,
      resourceId: 'nao-existe',
      startsAt: new Date('2026-12-18T19:00:00Z'),
      endsAt: new Date('2026-12-18T17:00:00Z'),
    });

    expect(result.value).toMatchObject({ code: 'FORBIDDEN_ACTION' });
  });

  it('slot removido não bloqueia novo slot na mesma janela', async () => {
    const hangar = makeResource();
    resources.items.push(hangar);
    slots.items.push(
      makeSlot({
        resourceId: hangar.id,
        window: makeWindow(new Date('2026-12-18T17:00:00Z'), new Date('2026-12-18T19:00:00Z')),
        deletedAt: new Date('2026-12-17T10:00:00Z'),
      }),
    );

    const result = await sut.execute({
      actor: admin,
      resourceId: hangar.id.toString(),
      startsAt: new Date('2026-12-18T17:00:00Z'),
      endsAt: new Date('2026-12-18T19:00:00Z'),
    });

    expect(result.isRight()).toBe(true);
  });

  describe('R10: o banco perde a corrida contra a checagem do use case', () => {
    class RacingSlotsRepository extends SlotsRepository {
      constructor(private readonly failure: Error) {
        super();
      }
      async findById() {
        return null;
      }
      async findByIdForUpdate() {
        return null;
      }
      async lockResource(): Promise<void> {}
      async findOverlapping() {
        return null;
      }
      async create(): Promise<void> {
        throw this.failure;
      }
      async save(): Promise<void> {}
    }

    const build = (failure: Error) =>
      new CreateSlotUseCase(
        resources,
        new RacingSlotsRepository(failure),
        new InMemoryTransactionManager(),
        domainEvents,
        dates,
      );

    it('SlotOverlapError do repositório vira Left e não dispara post-commit', async () => {
      const hangar = makeResource();
      resources.items.push(hangar);
      let fired = false;
      domainEvents.register(
        'slot.created',
        { handle: async () => void (fired = true) },
        'post-commit',
      );
      const overlap = new SlotOverlapError(
        'O Hangar 3 já tem um slot das 14:00 às 16:00 que sobrepõe este horário.',
      );

      const result = await build(overlap).execute({
        actor: admin,
        resourceId: hangar.id.toString(),
        startsAt: new Date('2026-12-18T17:00:00Z'),
        endsAt: new Date('2026-12-18T19:00:00Z'),
      });

      expect(result.isLeft()).toBe(true);
      expect(result.value).toMatchObject({
        code: 'SLOT_OVERLAP',
        message: 'O Hangar 3 já tem um slot das 14:00 às 16:00 que sobrepõe este horário.',
      });
      expect(fired).toBe(false);
    });

    it('o left sai DEPOIS do rollback: o erro lançado desfaz a transação, nada é confirmado', async () => {
      const hangar = makeResource();
      resources.items.push(hangar);
      const transactions = new TrackingTransactionManager();
      const useCase = new CreateSlotUseCase(
        resources,
        new RacingSlotsRepository(new SlotOverlapError('sobreposto')),
        transactions,
        domainEvents,
        dates,
      );

      const result = await useCase.execute({
        actor: admin,
        resourceId: hangar.id.toString(),
        startsAt: new Date('2026-12-18T17:00:00Z'),
        endsAt: new Date('2026-12-18T19:00:00Z'),
      });

      expect(result.isLeft()).toBe(true);
      expect(transactions).toMatchObject({ rollbacks: 1, commits: 0 });
    });

    it('outros erros do repositório são relançados', async () => {
      const hangar = makeResource();
      resources.items.push(hangar);

      await expect(
        build(new Error('conexão perdida')).execute({
          actor: admin,
          resourceId: hangar.id.toString(),
          startsAt: new Date('2026-12-18T17:00:00Z'),
          endsAt: new Date('2026-12-18T19:00:00Z'),
        }),
      ).rejects.toThrow('conexão perdida');
    });
  });
});
