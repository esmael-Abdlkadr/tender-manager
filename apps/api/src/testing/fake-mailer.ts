import type { EmailText } from '@tender/text';
import type { Mailer, SendResult } from '../emails/mailer.js';

export class FakeMailer implements Mailer {
  readonly emails: EmailText[] = [];
  private results: SendResult[] = [];

  willAnswer(...results: SendResult[]): void {
    this.emails.length = 0;
    this.results = results;
  }

  send(email: EmailText): Promise<SendResult> {
    this.emails.push(email);
    return Promise.resolve(this.results.shift() ?? 'sent');
  }
}
