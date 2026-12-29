const temporaryStatuses = new Set([502, 503, 504]);

export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function isTemporary(error: Error): boolean {
  return error instanceof ApiError
    ? temporaryStatuses.has(error.status)
    : error instanceof TypeError;
}
