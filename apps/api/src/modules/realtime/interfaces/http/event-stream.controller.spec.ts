import { EventEmitter } from 'node:events';
import type { RealtimeEvent } from '@apex/contracts';
import type { Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeDateProvider } from '@test/fakes/fake-date-provider';
import { DomainErrorHttpException } from '@/infra/http/domain-error-http.exception';
import { InMemoryRealtimeTicketsStore } from '@/modules/identity/infra/realtime/in-memory-realtime-tickets.store';
import { InMemoryRealtimeHub } from '../../infra/in-memory-realtime-hub';
import { EventStreamController } from './event-stream.controller';

/** Resposta do Express reduzida ao que o stream usa, com o que foi escrito em `chunks`. */
class FakeResponse extends EventEmitter {
  statusCode = 0;
  headers: Record<string, string> = {};
  chunks: string[] = [];
  flushed = false;
  writableEnded = false;
  destroyed = false;

  status(code: number) {
    this.statusCode = code;
    return this;
  }
  setHeader(name: string, value: string) {
    this.headers[name.toLowerCase()] = value;
    return this;
  }
  flushHeaders() {
    this.flushed = true;
  }
  write(chunk: string) {
    this.chunks.push(chunk);
    return true;
  }
  end() {
    this.writableEnded = true;
    this.emit('close');
    return this;
  }
  /** O cliente fechou a aba. */
  disconnect() {
    this.destroyed = true;
    this.emit('close');
  }
  get body() {
    return this.chunks.join('');
  }
}

const SLOT_ID = '0b9d6a52-7c5e-4d8a-9d55-2f5c6a1e3b10';
const event: RealtimeEvent = {
  type: 'slot.created',
  slotId: SLOT_ID,
  reservationId: null,
  occurredAt: '2026-12-18T12:00:00.000Z',
};

const OPTIONS = { maxLifetimeMs: 900_000, heartbeatMs: 25_000, retryMs: 3000 };

describe('EventStreamController', () => {
  let dates: FakeDateProvider;
  let tickets: InMemoryRealtimeTicketsStore;
  let hub: InMemoryRealtimeHub;
  let controller: EventStreamController;

  beforeEach(() => {
    vi.useFakeTimers();
    dates = new FakeDateProvider();
    tickets = new InMemoryRealtimeTicketsStore(() => dates.now());
    hub = new InMemoryRealtimeHub();
    controller = new EventStreamController(tickets, hub, dates, OPTIONS);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const ticketFor = (userId = 'u1') =>
    tickets.issue({ id: userId, role: 'AGENT' }, new Date(dates.now().getTime() + 30_000));

  async function open(ticket: string | undefined, userId = 'u1') {
    const res = new FakeResponse();
    await controller.handle({ ticket }, res as unknown as Response);
    return { res, userId };
  }

  async function rejection(promise: Promise<unknown>) {
    const error = await promise.then(
      () => null,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(DomainErrorHttpException);
    return (error as DomainErrorHttpException).domainError.code;
  }

  it('sem ticket é UNAUTHENTICATED e nada é escrito', async () => {
    const res = new FakeResponse();
    expect(await rejection(controller.handle({}, res as unknown as Response))).toBe(
      'UNAUTHENTICATED',
    );
    expect(res.flushed).toBe(false);
    expect(res.chunks).toEqual([]);
  });

  it('ticket inventado, vencido ou reusado é UNAUTHENTICATED', async () => {
    const res = new FakeResponse();
    const handle = (ticket: string) => controller.handle({ ticket }, res as unknown as Response);

    expect(await rejection(handle('inventado'))).toBe('UNAUTHENTICATED');

    const expired = await ticketFor();
    dates.advance(30_001);
    expect(await rejection(handle(expired))).toBe('UNAUTHENTICATED');

    const once = await ticketFor();
    await handle(once);
    expect(await rejection(handle(once))).toBe('UNAUTHENTICATED');
  });

  it('ticket válido abre o stream: 200, headers de SSE e `retry: 3000` primeiro', async () => {
    const { res } = await open(await ticketFor());

    expect(res.statusCode).toBe(200);
    expect(res.headers).toMatchObject({
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });
    expect(res.flushed).toBe(true);
    expect(res.chunks[0]).toBe('retry: 3000\n\n');
  });

  it('cada evento publicado sai como `data: <json>` só com os campos do contrato', async () => {
    const { res } = await open(await ticketFor());

    hub.publish({ ...event, passengerName: 'Fulano' } as RealtimeEvent);

    expect(res.chunks.at(-1)).toBe(`data: ${JSON.stringify(event)}\n\n`);
    expect(res.body).not.toContain('Fulano');
  });

  it('manda `: ping` a cada 25 s', async () => {
    const { res } = await open(await ticketFor());

    vi.advanceTimersByTime(24_999);
    expect(res.body).not.toContain(': ping');
    vi.advanceTimersByTime(1);
    expect(res.chunks.at(-1)).toBe(': ping\n\n');
    vi.advanceTimersByTime(25_000);
    expect(res.chunks.filter((c) => c === ': ping\n\n')).toHaveLength(2);
  });

  it('na vida máxima manda `event: expired`, fecha e não sobra timer nem inscrição', async () => {
    const { res } = await open(await ticketFor());

    vi.advanceTimersByTime(899_999);
    expect(res.writableEnded).toBe(false);
    vi.advanceTimersByTime(1);

    expect(res.chunks.at(-1)).toBe('event: expired\ndata: {}\n\n');
    expect(res.writableEnded).toBe(true);
    expect(hub.subscriberCount('u1')).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('quando o cliente fecha, cancela a inscrição e os timers', async () => {
    const { res } = await open(await ticketFor());
    expect(hub.subscriberCount('u1')).toBe(1);

    res.disconnect();
    hub.publish(event);

    expect(hub.subscriberCount('u1')).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(res.body).not.toContain('data:');
  });

  it('um erro na resposta (socket quebrado) não derruba o processo e limpa inscrição e timers', async () => {
    const { res } = await open(await ticketFor());

    // Sem ouvinte de 'error', o EventEmitter lançaria aqui (e derrubaria o processo).
    expect(() => res.emit('error', new Error('EPIPE'))).not.toThrow();
    hub.publish(event);

    expect(hub.subscriberCount('u1')).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(res.body).not.toContain('data:');
  });

  it('o 6º stream do mesmo usuário é TOO_MANY_STREAMS; outro usuário abre normalmente', async () => {
    for (let i = 0; i < 5; i++) await open(await ticketFor('u1'));
    const res = new FakeResponse();

    const code = await rejection(
      controller.handle({ ticket: await ticketFor('u1') }, res as unknown as Response),
    );

    expect(code).toBe('TOO_MANY_STREAMS');
    expect(res.flushed).toBe(false);
    expect(hub.subscriberCount('u1')).toBe(5);
    const other = await open(await ticketFor('u2'));
    expect(other.res.statusCode).toBe(200);
  });

  it('cliente que fechou enquanto o ticket era trocado não deixa inscrição nem timer', async () => {
    const res = new FakeResponse();
    res.destroyed = true;

    await controller.handle({ ticket: await ticketFor() }, res as unknown as Response);

    expect(hub.subscriberCount('u1')).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('no desligamento do app fecha os streams abertos', async () => {
    const a = await open(await ticketFor('u1'));
    const b = await open(await ticketFor('u2'));

    controller.beforeApplicationShutdown();

    expect(a.res.writableEnded && b.res.writableEnded).toBe(true);
    expect(hub.subscriberCount('u1') + hub.subscriberCount('u2')).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
