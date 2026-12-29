import { Module } from '@nestjs/common';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { EmailsController } from './emails.controller.js';
import { EmailsService } from './emails.service.js';
import { Gmail } from './gmail.js';
import { MAILER, type Mailer } from './mailer.js';

function createMailer(environment: Environment): Mailer | null {
  const {
    GMAIL_CLIENT_ID: clientId,
    GMAIL_CLIENT_SECRET: clientSecret,
    GMAIL_RECIPIENT: recipient,
    GMAIL_REFRESH_TOKEN: refreshToken,
  } = environment;
  return clientId && clientSecret && recipient && refreshToken
    ? new Gmail({ clientId, clientSecret, recipient, refreshToken })
    : null;
}

@Module({
  controllers: [EmailsController],
  providers: [
    EmailsService,
    {
      provide: MAILER,
      inject: [ENVIRONMENT],
      useFactory: createMailer,
    },
  ],
  exports: [EmailsService],
})
export class EmailsModule {}
