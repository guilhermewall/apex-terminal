import type { Role } from '@apex/contracts';

export interface RealtimeTicketOwner {
  id: string;
  role: Role;
}

/** Tickets de tempo real: uso único e vida curta, trocados por um stream SSE. */
export abstract class RealtimeTicketsStore {
  /** Guarda o dono e devolve o ticket opaco. */
  abstract issue(user: RealtimeTicketOwner, expiresAt: Date): Promise<string>;
  /** Remove o ticket sempre (uso único); `null` se não existe ou já venceu em `now`. */
  abstract consume(ticket: string, now: Date): Promise<RealtimeTicketOwner | null>;
}
