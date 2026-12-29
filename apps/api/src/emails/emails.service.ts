import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { EmailState } from '@tender/contract';
import type { EmailText } from '@tender/text';
import { Database, type Transaction } from '../db/database.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import {
  saveEmailState,
  type Sender,
  takeOneEmailOfToday,
  type TakenEmail,
  takeUnsentEmail,
  takeWaitingEmails,
} from './emails.queries.js';
import { MAILER, type Mailer } from './mailer.js';

@Injectable()
export class EmailsService implements OnModuleDestroy {
  private readonly logger = new Logger(EmailsService.name);
  private readonly running = new Set<Promise<void>>();

  constructor(
    private readonly database: Database,
    @Inject(MAILER) private readonly mailer: Mailer | null,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await Promise.all(this.running);
  }

  sendWaiting(sender: Sender): void {
    this.runInBackground(async () => {
      const emails = await this.as(sender, (tx) => takeWaitingEmails(tx, sender));
      for (const email of emails) {
        await this.deliver(sender, email);
      }
    });
  }

  async sendAgain(visitorId: VisitorId, emailId: string): Promise<boolean> {
    const email = await this.as(visitorId, (tx) => takeUnsentEmail(tx, visitorId, emailId));
    if (!email) {
      return false;
    }
    this.runInBackground(() => this.deliver(visitorId, email));
    return true;
  }

  private async deliver(sender: Sender, { id, ...email }: TakenEmail): Promise<void> {
    const state = await this.send(sender, email);
    await this.as(sender, (tx) => saveEmailState(tx, sender, id, state));
  }

  private async send(sender: Sender, email: EmailText): Promise<EmailState> {
    if (!this.mailer) {
      return 'notConnected';
    }
    const isAllowed = await this.as(sender, (tx) => takeOneEmailOfToday(tx, sender));
    return isAllowed ? this.mailer.send(email) : 'limitReached';
  }

  private as<T>(sender: Sender, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return sender === 'guard'
      ? this.database.asSystem(work)
      : this.database.asVisitor(sender, work);
  }

  private runInBackground(sending: () => Promise<void>): void {
    const work = sending()
      .catch((error: unknown) => {
        this.logger.error('An email stopped', error instanceof Error ? error.stack : '');
      })
      .finally(() => this.running.delete(work));
    this.running.add(work);
  }
}
