import { Logger } from '@nestjs/common';
import type { EmailText } from '@tender/text';
import {
  GoogleLogin,
  type GoogleLoginSettings,
  googleTimeLimitMs,
  nameOf,
} from '../google/google-login.js';
import type { Mailer, SendResult } from './mailer.js';

export type GmailSettings = GoogleLoginSettings & { recipient: string };

const sendUrl = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

export class Gmail implements Mailer {
  private readonly logger = new Logger(Gmail.name);

  private readonly login: GoogleLogin;

  constructor(private readonly settings: GmailSettings) {
    this.login = new GoogleLogin(settings);
  }

  async send(email: EmailText): Promise<SendResult> {
    const token = await this.login.readToken();
    return token ? this.sendWith(token, email) : 'failed';
  }

  private async sendWith(token: string, email: EmailText): Promise<SendResult> {
    try {
      const response = await fetch(sendUrl, {
        method: 'POST',
        signal: AbortSignal.timeout(googleTimeLimitMs),
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ raw: toRawMessage(email, this.settings.recipient) }),
      });
      if (response.ok) {
        return 'sent';
      }
      this.logger.warn(`Gmail answered with status ${response.status}`);
      return response.status < 500 ? 'failed' : 'unsure';
    } catch (error) {
      this.logger.warn(`Gmail did not answer: ${nameOf(error)}`);
      return 'unsure';
    }
  }
}

export function toRawMessage({ body, subject }: EmailText, recipient: string): string {
  return Buffer.from(
    [
      `To: ${recipient}`,
      `Subject: ${encodeHeader(subject)}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      ...splitEvery(76, toBase64(body)),
    ].join('\r\n'),
  ).toString('base64url');
}

function encodeHeader(words: string): string {
  const letters = Array.from(words);
  const parts = Array.from({ length: Math.ceil(letters.length / 10) }, (_, index) =>
    letters.slice(index * 10, (index + 1) * 10).join(''),
  );
  return parts.map((part) => `=?UTF-8?B?${toBase64(part)}?=`).join('\r\n ');
}

function splitEvery(length: number, words: string): string[] {
  return words.match(new RegExp(`.{1,${length}}`, 'g')) ?? [];
}

function toBase64(words: string): string {
  return Buffer.from(words).toString('base64');
}
