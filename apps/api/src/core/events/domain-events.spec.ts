import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AggregateRoot } from '../entities/aggregate-root';
import { UniqueEntityId } from '../entities/unique-entity-id';
import { DomainEvents, type DomainEventHandler } from './domain-events';
import type { DomainEvent } from './domain-event';

class ThingHappened implements DomainEvent {
  readonly name = 'ThingHappened';
  readonly occurredAt = new Date('2026-12-17T10:00:00Z');
  constructor(private readonly id: UniqueEntityId) {}
  aggregateId(): UniqueEntityId {
    return this.id;
  }
}

class Thing extends AggregateRoot<{ n: number }> {
  static create(): Thing {
    const t = new Thing({ n: 1 });
    t.addDomainEvent(new ThingHappened(t.id));
    return t;
  }
}

describe('UniqueEntityId', () => {
  it('gera uuid quando vazio e compara por valor', () => {
    const a = new UniqueEntityId();
    expect(a.toString()).toMatch(/^[0-9a-f-]{36}$/);
    expect(a.equals(new UniqueEntityId(a.toString()))).toBe(true);
    expect(a.equals(new UniqueEntityId())).toBe(false);
  });
});

describe('AggregateRoot', () => {
  it('domainEvents não permite mutar os eventos do agregado por fora', () => {
    const thing = Thing.create();

    const snapshot = thing.domainEvents as DomainEvent[];
    // @ts-expect-error o tipo é readonly: push é rejeitado em tempo de compilação
    thing.domainEvents.push(new ThingHappened(thing.id));
    snapshot.length = 0;

    expect(thing.domainEvents).toHaveLength(1);
  });
});

describe('DomainEvents', () => {
  let logger: { error: ReturnType<typeof vi.fn> };
  let events: DomainEvents;
  let calls: string[];

  const handler = (label: string, fn?: () => void): DomainEventHandler => ({
    handle: async () => {
      calls.push(label);
      fn?.();
    },
  });

  beforeEach(() => {
    logger = { error: vi.fn() };
    events = new DomainEvents(logger);
    calls = [];
  });

  it('roda handlers pre-commit antes e propaga erro', async () => {
    events.register('ThingHappened', handler('pre-1'), 'pre-commit');
    events.register(
      'ThingHappened',
      handler('pre-2', () => {
        throw new Error('falhou');
      }),
      'pre-commit',
    );
    events.register('ThingHappened', handler('pre-3'), 'pre-commit');
    events.register('ThingHappened', handler('post'), 'post-commit');
    const thing = Thing.create();

    await expect(events.dispatch(thing, 'pre-commit')).rejects.toThrow('falhou');

    expect(calls).toEqual(['pre-1', 'pre-2']);
  });

  it('pre-commit preserva eventos do agregado para o post-commit', async () => {
    events.register('ThingHappened', handler('pre'), 'pre-commit');
    const thing = Thing.create();

    await events.dispatch(thing, 'pre-commit');

    expect(thing.domainEvents).toHaveLength(1);
  });

  it('roda apenas handlers da fase e do evento, na ordem de registro', async () => {
    events.register('ThingHappened', handler('post-1'), 'post-commit');
    events.register('Other', handler('other'), 'post-commit');
    events.register('ThingHappened', handler('pre'), 'pre-commit');
    events.register('ThingHappened', handler('post-2'), 'post-commit');
    const thing = Thing.create();

    await events.dispatch(thing, 'post-commit');

    expect(calls).toEqual(['post-1', 'post-2']);
  });

  it('engole erro de handler post-commit, loga e limpa eventos do agregado', async () => {
    events.register(
      'ThingHappened',
      handler('post-1', () => {
        throw new Error('smtp caiu');
      }),
      'post-commit',
    );
    events.register('ThingHappened', handler('post-2'), 'post-commit');
    const thing = Thing.create();

    await expect(events.dispatch(thing, 'post-commit')).resolves.toBeUndefined();

    expect(calls).toEqual(['post-1', 'post-2']);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error.mock.calls[0]?.[1]).toMatchObject({ event: 'ThingHappened' });
    expect(thing.domainEvents).toHaveLength(0);
  });

  it('funciona sem logger (no-op por padrão)', async () => {
    const silent = new DomainEvents();
    silent.register(
      'ThingHappened',
      handler('x', () => {
        throw new Error('boom');
      }),
      'post-commit',
    );

    await expect(silent.dispatch(Thing.create(), 'post-commit')).resolves.toBeUndefined();
  });
});
