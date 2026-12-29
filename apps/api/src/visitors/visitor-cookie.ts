import type { CookieOptions, Request, Response } from 'express';
import { type VisitorId, visitorIdSchema } from './visitor-id.js';

const cookieName = 'visitor';
const thirtyDays = 30 * 24 * 60 * 60 * 1000;

export function readVisitorCookie(request: Request): VisitorId | null {
  const signedCookies: Record<string, unknown> = request.signedCookies;
  return visitorIdSchema.safeParse(signedCookies[cookieName]).data ?? null;
}

export function writeVisitorCookie(
  response: Response,
  visitorId: VisitorId,
  options: Pick<CookieOptions, 'secure'>,
): void {
  response.cookie(cookieName, visitorId, {
    ...options,
    httpOnly: true,
    maxAge: thirtyDays,
    path: '/api',
    sameSite: 'lax',
    signed: true,
  });
}
