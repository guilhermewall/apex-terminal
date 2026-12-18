import type { PinoLogger } from 'nestjs-pino';
import { type MailMessage, Mailer } from '../domain/mailer';
import { maskEmail } from './console-mailer';

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
/** Timeout da Brevo (valor fixo do tempo real). */
const TIMEOUT_MS = 8_000;

export interface BrevoMailerOptions {
  apiKey: string;
  fromEmail: string;
  fromName: string;
  timeoutMs?: number;
}

/** Causa da falha, fixa e sem dado pessoal: é o `errCode` que o log de BackgroundJobs mostra. */
export type BrevoMailerErrorCode = 'BREVO_HTTP' | 'TIMEOUT' | 'NETWORK';

/**
 * Falha do envio. `status` é o HTTP da Brevo (só em BREVO_HTTP) e `brevoCode` o `code` do corpo de
 * erro dela (ex.: "unauthorized"). Nunca carrega destinatário, assunto nem conteúdo do e-mail.
 */
export class BrevoMailerError extends Error {
  override readonly name = 'BrevoMailerError';

  constructor(
    message: string,
    readonly code: BrevoMailerErrorCode,
    readonly status?: number,
    readonly brevoCode?: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
  }
}

/** Envia pela API transacional da Brevo com `fetch` nativo, atrás da porta `Mailer`. */
export class BrevoMailer extends Mailer {
  private readonly timeoutMs: number;

  constructor(
    private readonly logger: PinoLogger,
    private readonly options: BrevoMailerOptions,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    super();
    this.logger.setContext(BrevoMailer.name);
    this.timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  }

  async send(message: MailMessage): Promise<void> {
    let response: Response;
    try {
      response = await this.fetchFn(BREVO_URL, {
        method: 'POST',
        headers: {
          'api-key': this.options.apiKey,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: this.options.fromName, email: this.options.fromEmail },
          to: [{ email: message.to }],
          subject: message.subject,
          htmlContent: message.html,
          textContent: message.text,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      throw new BrevoMailerError(
        timedOut ? `Brevo: tempo esgotado (${this.timeoutMs} ms)` : 'Brevo: falha de rede',
        timedOut ? 'TIMEOUT' : 'NETWORK',
        undefined,
        undefined,
        { cause: error },
      );
    }

    const body = await readJson(response);
    if (!response.ok) {
      const brevoCode = typeof body?.code === 'string' ? body.code : undefined;
      throw new BrevoMailerError(
        `Brevo: respondeu ${response.status}${brevoCode ? ` (${brevoCode})` : ''}`,
        'BREVO_HTTP',
        response.status,
        brevoCode,
      );
    }

    const to = maskEmail(message.to);
    const messageId = typeof body?.messageId === 'string' ? body.messageId : undefined;
    this.logger.info(
      { to, subject: message.subject, messageId },
      `[Mailer] enviado to=${to} messageId=${messageId ?? '-'}`,
    );
  }
}

async function readJson(response: Response): Promise<Record<string, unknown> | undefined> {
  try {
    const parsed: unknown = await response.json();
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}
