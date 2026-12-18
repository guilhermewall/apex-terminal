import { Module } from '@nestjs/common';
import { Mailer } from './domain/mailer';
import { ConsoleMailer } from './infra/console-mailer';

/** O BrevoMailer entra no Plano 4, escolhido por MAIL_PROVIDER; o resto do código só vê `Mailer`. */
@Module({
  providers: [{ provide: Mailer, useClass: ConsoleMailer }],
  exports: [Mailer],
})
export class NotificationsModule {}
