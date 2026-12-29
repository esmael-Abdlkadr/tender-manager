import { afterEach, describe, expect, it, vi } from 'vitest';
import { Gmail, toRawMessage } from './gmail.js';

const email = { subject: '1 promise broken: Système pour l’école', body: 'Hello,\n\n£5 → £6' };
const settings = {
  clientId: 'client',
  clientSecret: 'secret',
  refreshToken: 'refresh',
  recipient: 'team@tender.test',
};

function googleAnswers(...answers: (Response | Error)[]) {
  const fetchFromGoogle = vi.fn<typeof fetch>(() => {
    const answer = answers.shift() ?? new Error('No answer');
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  });
  vi.stubGlobal('fetch', fetchFromGoogle);
  return fetchFromGoogle;
}

const loggedIn = () => Response.json({ access_token: 'token' });
const answeredWith = (status: number) => Response.json({}, { status });

describe('Gmail', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends one message with the login token', async () => {
    const fetchFromGoogle = googleAnswers(loggedIn(), answeredWith(200));

    expect(await new Gmail(settings).send(email)).toBe('sent');

    expect(fetchFromGoogle).toHaveBeenCalledTimes(2);
    const [url, init] = fetchFromGoogle.mock.lastCall ?? [];
    expect(url).toBe('https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer token');
    expect(init?.body).toBe(JSON.stringify({ raw: toRawMessage(email, settings.recipient) }));
  });

  it.each([
    ['failed', 'the login is refused', [answeredWith(400)]],
    ['failed', 'the login has no answer', [new TypeError('No network')]],
    ['failed', 'the message is refused', [loggedIn(), answeredWith(403)]],
    ['unsure', 'Gmail has a problem', [loggedIn(), answeredWith(503)]],
    ['unsure', 'Gmail does not answer', [loggedIn(), new DOMException('Slow', 'TimeoutError')]],
  ])('is %s when %s', async (result, _, answers) => {
    googleAnswers(...answers);

    expect(await new Gmail(settings).send(email)).toBe(result);
  });

  it('writes a message that keeps every letter', () => {
    const message = Buffer.from(toRawMessage(email, settings.recipient), 'base64url').toString();
    const [head = '', body = ''] = message.split('\r\n\r\n');
    const subject = [...head.matchAll(/=\?UTF-8\?B\?(.+?)\?=/g)].map(([, part = '']) =>
      Buffer.from(part, 'base64').toString(),
    );

    expect(head).toContain('To: team@tender.test\r\n');
    expect(subject.join('')).toBe(email.subject);
    expect(Buffer.from(body, 'base64').toString()).toBe(email.body);
    expect(Math.max(...message.split('\r\n').map((line) => line.length))).toBeLessThan(78);
  });

  it('never lets a subject add a header', () => {
    const message = toRawMessage({ subject: 'Hi\r\nBcc: x@evil.test', body: '' }, 'a@b.test');

    expect(Buffer.from(message, 'base64url').toString()).not.toContain('Bcc');
  });
});
