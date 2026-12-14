import { AiHttpError, postWithRetry } from './http';

const realFetch = (global as any).fetch;

function stubFetch(responses: Array<number | Error>) {
  let calls = 0;
  (global as any).fetch = async () => {
    const r = responses[Math.min(calls, responses.length - 1)];
    calls++;
    if (r instanceof Error) throw r;
    return { ok: r >= 200 && r < 300, status: r, headers: { get: () => null } };
  };
  return () => calls;
}

describe('postWithRetry', () => {
  it('retries a 429 and then succeeds', async () => {
    const calls = stubFetch([429, 200]);
    const res = await postWithRetry('http://x', {}, {}, { label: 'T', baseDelayMs: 1 });
    expect(res.status).toBe(200);
    expect(calls()).toBe(2);
    (global as any).fetch = realFetch;
  });

  it('does not retry a 400', async () => {
    const calls = stubFetch([400, 200]);
    let err: any;
    try { await postWithRetry('http://x', {}, {}, { label: 'T', baseDelayMs: 1 }); } catch (e) { err = e; }
    expect(err instanceof AiHttpError).toBe(true);
    expect(err.status).toBe(400);
    expect(calls()).toBe(1);
    (global as any).fetch = realFetch;
  });

  it('gives up after maxAttempts on 503', async () => {
    const calls = stubFetch([503]);
    let err: any;
    try { await postWithRetry('http://x', {}, {}, { label: 'T', maxAttempts: 3, baseDelayMs: 1 }); } catch (e) { err = e; }
    expect(err.status).toBe(503);
    expect(calls()).toBe(3);
    (global as any).fetch = realFetch;
  });

  it('turns a connection failure into a readable error', async () => {
    const e: any = new TypeError('fetch failed');
    e.cause = { code: 'ECONNREFUSED' };
    stubFetch([e]);
    let err: any;
    try { await postWithRetry('http://x', {}, {}, { label: 'Ollama', baseDelayMs: 1 }); } catch (x) { err = x; }
    expect(err.message).toMatch(/Ollama: cannot connect \(ECONNREFUSED\)/);
    (global as any).fetch = realFetch;
  });
});
