import { Logger } from '@nestjs/common';
import { z } from 'zod';

export type GoogleLoginSettings = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
};

const tokenUrl = 'https://oauth2.googleapis.com/token';
export const googleTimeLimitMs = 20_000;

const tokenSchema = z.object({ access_token: z.string().min(1) });

export class GoogleLogin {
  private readonly logger = new Logger(GoogleLogin.name);

  constructor(private readonly settings: GoogleLoginSettings) {}

  async readToken(): Promise<string | null> {
    const { clientId, clientSecret, refreshToken } = this.settings;
    try {
      const response = await fetch(tokenUrl, {
        method: 'POST',
        signal: AbortSignal.timeout(googleTimeLimitMs),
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
}

export function nameOf(error: unknown): string {
  return error instanceof Error ? error.name : 'unknown error';
}
