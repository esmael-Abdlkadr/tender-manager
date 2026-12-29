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

export class NetworkError extends Error {
  override readonly name = 'NetworkError';

  constructor() {
    super('The server cannot be reached. Check your internet and try again.');
  }
}

export function isTemporary(error: Error): boolean {
  return error instanceof ApiError
    ? temporaryStatuses.has(error.status)
    : error instanceof NetworkError;
}
