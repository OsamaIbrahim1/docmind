import { SseEventParser } from './sse';

describe('SseEventParser', () => {
  it('parses named events', () => {
    const p = new SseEventParser();
    expect(p.feed('event: token\ndata: {"text":"Hi"}\n\n')).toEqual([{ event: 'token', data: '{"text":"Hi"}' }]);
  });

  it('defaults the event name to message', () => {
    expect(new SseEventParser().feed('data: x\n\n')).toEqual([{ event: 'message', data: 'x' }]);
  });

  it('waits for events split across network chunks', () => {
    const p = new SseEventParser();
    expect(p.feed('event: tok')).toEqual([]);
    expect(p.feed('en\ndata: {"a":')).toEqual([]);
    expect(p.feed('1}\n\nevent: done\ndata: {}\n\n')).toEqual([
      { event: 'token', data: '{"a":1}' },
      { event: 'done', data: '{}' },
    ]);
  });

  it('handles CRLF and comments', () => {
    expect(new SseEventParser().feed(': ping\r\n\r\nevent: done\r\ndata: {}\r\n\r\n')).toEqual([{ event: 'done', data: '{}' }]);
  });

  it('keeps Arabic text intact when a chunk boundary falls inside an event', () => {
    const p = new SseEventParser();
    p.feed('event: token\ndata: {"text":"مر');
    expect(p.feed('حبا"}\n\n')).toEqual([{ event: 'token', data: '{"text":"مرحبا"}' }]);
  });

  it('flushes a final event without a blank line', () => {
    const p = new SseEventParser();
    p.feed('event: done\ndata: {}');
    expect(p.flush()).toEqual([{ event: 'done', data: '{}' }]);
  });
});
