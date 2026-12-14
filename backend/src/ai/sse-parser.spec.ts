import { SseParser, extractGeminiText } from './sse-parser';

describe('SseParser', () => {
  it('parses a complete event', () => {
    expect(new SseParser().feed('data: {"a":1}\n\n')).toEqual(['{"a":1}']);
  });

  it('waits for the rest of an event split across chunks', () => {
    const p = new SseParser();
    expect(p.feed('data: {"a"')).toEqual([]);
    expect(p.feed(':1}\n')).toEqual([]);
    expect(p.feed('\ndata: {"b":2}\n\n')).toEqual(['{"a":1}', '{"b":2}']);
  });

  it('handles CRLF line endings', () => {
    expect(new SseParser().feed('data: x\r\n\r\ndata: y\r\n\r\n')).toEqual(['x', 'y']);
  });

  it('ignores comments and other fields', () => {
    expect(new SseParser().feed(': ping\n\nevent: message\ndata: ok\n\n')).toEqual(['ok']);
  });

  it('flushes a last event that has no blank line', () => {
    const p = new SseParser();
    expect(p.feed('data: tail')).toEqual([]);
    expect(p.flush()).toEqual(['tail']);
  });
});

describe('extractGeminiText', () => {
  it('joins the text parts', () => {
    const ev = JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Hel' }, { text: 'lo' }] } }] });
    expect(extractGeminiText(ev)).toBe('Hello');
  });
  it('returns an empty string for events without text', () => {
    expect(extractGeminiText('{"usageMetadata":{}}')).toBe('');
    expect(extractGeminiText('not json')).toBe('');
  });
});
