import { describe, expect, it } from 'vitest';
import { InMemoryRealtimeTicketsStore } from './in-memory-realtime-tickets.store';

const NOW = new Date('2026-12-18T12:00:00.000Z');
const later = (ms: number) => new Date(NOW.getTime() + ms);
const owner = { id: 'user-1', role: 'AGENT' } as const;

describe('InMemoryRealtimeTicketsStore', () => {
  it('o ticket emitido é consumido uma única vez', async () => {
    const store = new InMemoryRealtimeTicketsStore();
    const ticket = await store.issue(owner, later(30_000));

    expect(await store.consume(ticket, NOW)).toEqual(owner);
    expect(await store.consume(ticket, NOW)).toBeNull();
  });

  it('ticket vencido dá null (e é removido)', async () => {
    const store = new InMemoryRealtimeTicketsStore();
    const ticket = await store.issue(owner, later(30_000));

    expect(await store.consume(ticket, later(30_001))).toBeNull();
    expect(await store.consume(ticket, NOW)).toBeNull();
  });

  it('vale até o instante exato de expiração', async () => {
    const store = new InMemoryRealtimeTicketsStore();
    const ticket = await store.issue(owner, later(30_000));

    expect(await store.consume(ticket, later(30_000))).toEqual(owner);
  });

  it('ticket desconhecido dá null', async () => {
    const store = new InMemoryRealtimeTicketsStore();

    expect(await store.consume('inventado', NOW)).toBeNull();
  });

  it('o ticket tem ao menos 32 bytes aleatórios em base64url e não se repete', async () => {
    const store = new InMemoryRealtimeTicketsStore();
    const a = await store.issue(owner, later(30_000));
    const b = await store.issue(owner, later(30_000));

    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(a, 'base64url').length).toBeGreaterThanOrEqual(32);
    expect(a).not.toBe(b);
  });

  it('limpa tickets vencidos no issue seguinte (o mapa não cresce sem limite)', async () => {
    let clock = NOW;
    const store = new InMemoryRealtimeTicketsStore(() => clock);
    await store.issue(owner, later(1_000));
    await store.issue(owner, later(2_000));
    expect(store.size).toBe(2);

    // O novo ticket nasce quando os dois anteriores já venceram.
    clock = later(10_000);
    await store.issue(owner, later(40_000));

    expect(store.size).toBe(1);
  });
});
