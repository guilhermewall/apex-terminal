/** Mesmo e-mail com caixa ou espaços diferentes cai no mesmo balde. */
export function normalizeLoginEmail(body: unknown): string | undefined {
  const email = (body as { email?: unknown } | null | undefined)?.email;
  if (typeof email !== 'string') return undefined;
  const normalized = email.trim().toLowerCase();
  return normalized === '' ? undefined : normalized;
}

interface Window {
  failures: number;
  resetsAt: number;
}

/**
 * Balde de login por e-mail que conta só FALHAS (credenciais inválidas), em memória.
 *
 * Login certo não consome nem zera o balde: várias pessoas na mesma conta de demonstração não se
 * bloqueiam, e um acerto no meio não devolve tentativas a quem está adivinhando a senha. A janela
 * é fixa, aberta pela primeira falha; ao atingir `limit`, o e-mail fica bloqueado até ela fechar.
 */
export class LoginFailureLimiter {
  private readonly windows = new Map<string, Window>();

  constructor(private readonly options: { limit: number; ttlSeconds: number }) {}

  /** Segundos até liberar, ou `null` se o e-mail ainda pode tentar. */
  retryAfterSeconds(email: string, now: number): number | null {
    const window = this.current(email, now);
    if (!window || window.failures < this.options.limit) return null;
    return Math.ceil((window.resetsAt - now) / 1000);
  }

  recordFailure(email: string, now: number): void {
    const window = this.current(email, now);
    if (window) {
      window.failures += 1;
      return;
    }
    this.sweep(now);
    this.windows.set(email, { failures: 1, resetsAt: now + this.options.ttlSeconds * 1000 });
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
