import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { type MailMessage, Mailer } from '../domain/mailer';

/** `g***@dominio.com`: o log nunca carrega o endereço completo do passageiro. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return '***';
  return `${email[0]}***${email.slice(at)}`;
}

/** Mailer de desenvolvimento: só loga destinatário (mascarado) e assunto, jamais o corpo. */
@Injectable()
export class ConsoleMailer extends Mailer {
  constructor(private readonly logger: PinoLogger) {
    super();
    this.logger.setContext(ConsoleMailer.name);
  }

  async send(message: MailMessage): Promise<void> {
    const to = maskEmail(message.to);
    this.logger.info(
      { to, subject: message.subject },
      `[Mailer] to=${to} subject="${message.subject}"`,
    );
  }
}
