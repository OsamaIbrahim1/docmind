export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** NestJS errors look like { statusCode, message: string | string[], error }. */
export function messageFrom(body: unknown, fallback: string): string {
  const m = (body as { message?: unknown } | null)?.message;
  if (typeof m === 'string' && m) return m;
  if (Array.isArray(m) && m.length) return m.filter((x) => typeof x === 'string').join('. ');
  return fallback;
}

export function friendlyStatus(status: number): string {
  if (status === 401) return 'Your session expired. Please sign in again.';
  if (status === 429) return 'Too many requests. Please wait a minute and try again.';
  if (status >= 500) return 'The server had a problem. Please try again.';
  return 'Something went wrong.';
}
