import { normalizeEmail } from '@/modules/identity/domain/user/enterprise/entities/user';

/** E-mail do corpo do login, normalizado como o domínio de identity faz; sem e-mail em texto, `undefined`. */
export function normalizeLoginEmail(body: unknown): string | undefined {
  const email = (body as { email?: unknown } | null | undefined)?.email;
  if (typeof email !== 'string') return undefined;
  const normalized = normalizeEmail(email);
  return normalized === '' ? undefined : normalized;
}

interface Window {
  failures: number;
  resetsAt: number;
}

export type Reservation = { reserved: true } | { reserved: false; retryAfterSeconds: number };

/**
 * Balde de login por e-mail que conta só FALHAS (credenciais inválidas), em memória.
 *
 * Cada tentativa reserva uma vaga ANTES de verificar a senha (`tryReserve`), e a vaga é
 * devolvida (`refund`) quando o resultado não é falha de credencial. Reservar antes fecha a
 * janela entre checar e contar: N tentativas simultâneas não passam todas pela checagem.
 *
 * Login certo não consome nem zera o balde: várias pessoas na mesma conta de demonstração não se
 * bloqueiam, e um acerto no meio não devolve tentativas a quem está adivinhando a senha. A janela
 * é fixa, aberta pela primeira reserva; atingido `limit`, o e-mail fica bloqueado até ela fechar.
 */
export class LoginFailureLimiter {
  private readonly windows = new Map<string, Window>();

  constructor(private readonly options: { limit: number; ttlSeconds: number }) {}

  tryReserve(email: string, now: number): Reservation {
    const window = this.current(email, now);
    if (!window) {
      this.sweep(now);
      this.windows.set(email, { failures: 1, resetsAt: now + this.options.ttlSeconds * 1000 });
      return { reserved: true };
    }
    if (window.failures >= this.options.limit) {
      return { reserved: false, retryAfterSeconds: Math.ceil((window.resetsAt - now) / 1000) };
    }
    window.failures += 1;
    return { reserved: true };
  }

  /** Devolve uma vaga reservada; janela vencida é ignorada, e a vazia é descartada. */
  refund(email: string, now: number): void {
    const window = this.current(email, now);
    if (!window) return;
    window.failures -= 1;
    if (window.failures <= 0) this.windows.delete(email);
  }

  private current(email: string, now: number): Window | undefined {
    const window = this.windows.get(email);
    if (window && window.resetsAt <= now) {
      this.windows.delete(email);
      return undefined;
    }
    return window;
  }

  /** Descarta janelas vencidas ao abrir uma nova, para o mapa não crescer sem limite. */
  private sweep(now: number): void {
    for (const [email, window] of this.windows) {
      if (window.resetsAt <= now) this.windows.delete(email);
    }
  }
}
