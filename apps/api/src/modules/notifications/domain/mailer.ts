export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * Porta de envio de e-mail. Implementações: ConsoleMailer (padrão) e BrevoMailer, escolhidos por MAIL_PROVIDER.
 * Quem chama (handlers pós-commit) trata falha como log; o envio nunca desfaz a reserva.
 */
export abstract class Mailer {
  abstract send(message: MailMessage): Promise<void>;
}
