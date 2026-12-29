import type { EmailText } from '@tender/text';

export type SendResult = 'sent' | 'failed' | 'unsure';

export type Mailer = { send: (email: EmailText) => Promise<SendResult> };

export const MAILER = Symbol('MAILER');
