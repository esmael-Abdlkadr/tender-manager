import { z } from 'zod';
import { ApiError, NetworkError } from './api-error';

const errorBodySchema = z.object({ message: z.string() });

export async function request<T>(
  schema: z.ZodType<T>,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await send(path, init);
  return schema.parse(await response.json());
}

export async function send(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(`/api/${path}`, init).catch(() => {
    throw new NetworkError();
  });
  if (!response.ok) {
    throw new ApiError(response.status, await readMessage(response));
  }
  return response;
}

export function sendJson(method: 'POST' | 'PUT', path: string, body: unknown): Promise<Response> {
  return send(path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readMessage(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  return errorBodySchema.safeParse(body).data?.message ?? 'The server did not answer correctly';
}
