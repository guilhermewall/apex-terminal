import type { RealtimeTicketResponse } from '@apex/contracts';

export class RealtimeTicketPresenter {
  static toHTTP(issued: { ticket: string; expiresAt: Date }): RealtimeTicketResponse {
    return { ticket: issued.ticket, expiresAt: issued.expiresAt.toISOString() };
  }
}
