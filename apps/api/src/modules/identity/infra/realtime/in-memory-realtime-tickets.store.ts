import { randomBytes } from 'node:crypto';
import type { Role } from '@apex/contracts';
import { RealtimeTicketsStore } from '@/modules/identity/domain/user/application/repositories/realtime-tickets.store';

interface Entry {
  user: { id: string; role: Role };
  expiresAt: Date;
}

/**
 * Tickets em memória do processo (instância única, spec §9): sem timers, a limpeza dos vencidos
 * acontece no `issue` seguinte, então o mapa não cresce sem limite.
 */
export class InMemoryRealtimeTicketsStore extends RealtimeTicketsStore {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly clock: () => Date = () => new Date()) {
    super();
  }

  get size(): number {
    return this.entries.size;
  }

  async issue(user: { id: string; role: Role }, expiresAt: Date): Promise<string> {
    this.dropExpired(this.clock());
    const ticket = randomBytes(32).toString('base64url');
    this.entries.set(ticket, { user: { id: user.id, role: user.role }, expiresAt });
    return ticket;
  }

  async consume(ticket: string, now: Date): Promise<{ id: string; role: Role } | null> {
    const entry = this.entries.get(ticket);
    if (!entry) return null;
    // Uso único: sai do mapa mesmo quando já venceu.
    this.entries.delete(ticket);
    return now.getTime() > entry.expiresAt.getTime() ? null : entry.user;
  }

  private dropExpired(now: Date): void {
    for (const [ticket, entry] of this.entries) {
      if (now.getTime() > entry.expiresAt.getTime()) this.entries.delete(ticket);
    }
  }
}
