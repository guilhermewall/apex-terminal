import { FakeDateProvider } from '@test/fakes/fake-date-provider';
import { describe, expect, it } from 'vitest';
import { InMemoryRealtimeTicketsStore } from '@/modules/identity/infra/realtime/in-memory-realtime-tickets.store';
import { IssueRealtimeTicketUseCase } from './issue-realtime-ticket.use-case';

describe('IssueRealtimeTicketUseCase', () => {
  it('emite um ticket que vale 30 s e pertence a quem pediu', async () => {
    const dates = new FakeDateProvider(new Date('2026-12-18T12:00:00.000Z'));
    const tickets = new InMemoryRealtimeTicketsStore(() => dates.now());
    const useCase = new IssueRealtimeTicketUseCase(tickets, dates);

    const result = await useCase.execute({ userId: 'user-1', role: 'VIEWER' });

    expect(result.isRight()).toBe(true);
    if (!result.isRight()) return;
    expect(result.value.expiresAt).toEqual(new Date('2026-12-18T12:00:30.000Z'));
    expect(await tickets.consume(result.value.ticket, dates.now())).toEqual({
      id: 'user-1',
      role: 'VIEWER',
    });
  });

  it('o ticket vence depois dos 30 s', async () => {
    const dates = new FakeDateProvider();
    const tickets = new InMemoryRealtimeTicketsStore(() => dates.now());
    const result = await new IssueRealtimeTicketUseCase(tickets, dates).execute({
      userId: 'user-1',
      role: 'ADMIN',
    });
    if (!result.isRight()) throw new Error('esperava sucesso');

    dates.advance(30_001);

    expect(await tickets.consume(result.value.ticket, dates.now())).toBeNull();
  });
});
