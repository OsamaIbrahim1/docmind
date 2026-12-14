export class AiHttpError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

export interface PostOptions {
  /** Short name used in error messages, e.g. "Gemini" or "Ollama". */
  label: string;
  signal?: AbortSignal;
  maxAttempts?: number;
  baseDelayMs?: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * POST JSON with retry for 429 and 5xx (free tiers rate-limit often).
 * Error messages contain the status only, never the response body, because bodies can echo the request.
 */
export async function postWithRetry(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  opts: PostOptions,
): Promise<Response> {
  const maxAttempts = opts.maxAttempts ?? 4;
  const base = opts.baseDelayMs ?? 700;

  for (let attempt = 1; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
        signal: opts.signal,
      });
    } catch (err: any) {
      if (opts.signal?.aborted) throw err; // the client left, not an AI failure
      throw new AiHttpError(`${opts.label}: cannot connect (${err?.cause?.code ?? err?.message ?? 'network error'})`);
    }
    if (res.ok) return res;

    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= maxAttempts) {
      throw new AiHttpError(`${opts.label} returned HTTP ${res.status}`, res.status);
    }
    const retryAfter = Number(res.headers.get('retry-after'));
    const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2 ** attempt * base;
    await sleep(Math.min(wait, 15_000));
  }
}
