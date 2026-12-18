import type { Role } from '@apex/contracts';
import type { DateProvider } from '@/core/ports/date-provider';
import { type Either, right } from '@/core/either';
import type { RealtimeTicketsStore } from '../repositories/realtime-tickets.store';

export const REALTIME_TICKET_TTL_MS = 30_000;

export interface IssueRealtimeTicketInput {
  userId: string;
  role: Role;
}

export type IssueRealtimeTicketOutput = Either<never, { ticket: string; expiresAt: Date }>;

export class IssueRealtimeTicketUseCase {
  constructor(
    private readonly tickets: RealtimeTicketsStore,
    private readonly dates: DateProvider,
  ) {}

  async execute(input: IssueRealtimeTicketInput): Promise<IssueRealtimeTicketOutput> {
    const expiresAt = new Date(this.dates.now().getTime() + REALTIME_TICKET_TTL_MS);
    const ticket = await this.tickets.issue({ id: input.userId, role: input.role }, expiresAt);
    return right({ ticket, expiresAt });
  }
}
