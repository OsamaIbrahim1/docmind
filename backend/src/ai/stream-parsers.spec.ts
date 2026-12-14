import { NdjsonParser, extractOllamaText, extractOpenAiDelta } from './stream-parsers';

describe('NdjsonParser', () => {
  it('returns complete lines and keeps the partial one', () => {
    const p = new NdjsonParser();
    expect(p.feed('{"a":1}\n{"b"')).toEqual(['{"a":1}']);
    expect(p.feed(':2}\n')).toEqual(['{"b":2}']);
  });
  it('flushes a last line without newline', () => {
    const p = new NdjsonParser();
    p.feed('{"x":1}');
    expect(p.flush()).toEqual(['{"x":1}']);
  });
});

describe('extractOllamaText', () => {
  it('reads content and done', () => {
    expect(extractOllamaText('{"message":{"content":"Hi"},"done":false}')).toEqual({ text: 'Hi', done: false });
    expect(extractOllamaText('{"message":{"content":""},"done":true}')).toEqual({ text: '', done: true });
  });
  it('ignores bad lines', () => {
    expect(extractOllamaText('oops')).toEqual({ text: '', done: false });
  });
});

describe('extractOpenAiDelta', () => {
  it('reads the delta content', () => {
    expect(extractOpenAiDelta('{"choices":[{"delta":{"content":"Hel"}}]}')).toBe('Hel');
  });
  it('handles [DONE], role-only deltas and junk', () => {
    expect(extractOpenAiDelta('[DONE]')).toBe('');
    expect(extractOpenAiDelta('{"choices":[{"delta":{"role":"assistant"}}]}')).toBe('');
    expect(extractOpenAiDelta('nope')).toBe('');
  });
});
