import { type MailMessage, Mailer } from '@/modules/notifications/domain/mailer';

export class FakeMailer extends Mailer {
  sent: MailMessage[] = [];
  /** Quando definido, `send` lança (simula provedor fora do ar). */
  failWith: Error | null = null;

  async send(message: MailMessage): Promise<void> {
    if (this.failWith) throw this.failWith;
    this.sent.push(message);
  }
}
