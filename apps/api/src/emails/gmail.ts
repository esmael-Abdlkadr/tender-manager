import { Logger } from '@nestjs/common';
import type { EmailText } from '@tender/text';
import { z } from 'zod';
import type { Mailer, SendResult } from './mailer.js';

export type GmailSettings = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  recipient: string;
};

const tokenUrl = 'https://oauth2.googleapis.com/token';
const sendUrl = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const timeLimitMs = 20_000;

const tokenSchema = z.object({ access_token: z.string().min(1) });

export class Gmail implements Mailer {
  private readonly logger = new Logger(Gmail.name);

  constructor(private readonly settings: GmailSettings) {}

  async send(email: EmailText): Promise<SendResult> {
    const token = await this.readToken();
    return token ? this.sendWith(token, email) : 'failed';
  }

  private async readToken(): Promise<string | null> {
    const { clientId, clientSecret, refreshToken } = this.settings;
    try {
      const response = await fetch(tokenUrl, {
        method: 'POST',
        signal: AbortSignal.timeout(timeLimitMs),
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token',
        }),
      });
      if (response.ok) {
        return tokenSchema.parse(await response.json()).access_token;
      }
      this.logger.warn(`Google refused the login with status ${response.status}`);
    } catch (error) {
      this.logger.warn(`Google did not answer the login: ${nameOf(error)}`);
    }
    return null;
  }

  private async sendWith(token: string, email: EmailText): Promise<SendResult> {
    try {
      const response = await fetch(sendUrl, {
        method: 'POST',
        signal: AbortSignal.timeout(timeLimitMs),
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

function nameOf(error: unknown): string {
  return error instanceof Error ? error.name : 'unknown error';
}
