import { Module } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { EnvService } from '@/infra/env/env.service';
import { Mailer } from './domain/mailer';
import { BrevoMailer } from './infra/brevo-mailer';
import { ConsoleMailer } from './infra/console-mailer';

/** MAIL_PROVIDER escolhe o adaptador; o resto do código só vê `Mailer`. */
@Module({
  providers: [
    {
      provide: Mailer,
      inject: [EnvService, PinoLogger],
      useFactory: (env: EnvService, logger: PinoLogger): Mailer => {
        if (env.get('MAIL_PROVIDER') === 'brevo') {
          return new BrevoMailer(logger, {
            // O schema do env já exige BREVO_API_KEY com MAIL_PROVIDER=brevo.
            apiKey: env.get('BREVO_API_KEY') as string,
            fromEmail: env.get('MAIL_FROM'),
            fromName: env.get('MAIL_FROM_NAME'),
          });
        }
        return new ConsoleMailer(logger);
      },
    },
  ],
  exports: [Mailer],
})
export class NotificationsModule {}
