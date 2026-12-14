export interface SseEvent {
  event: string;
  data: string;
}

/**
 * Incremental Server-Sent Events parser. fetch() is used instead of EventSource because
 * EventSource cannot send POST bodies or an Authorization header.
 */
export class SseEventParser {
  private buffer = '';

  feed(text: string): SseEvent[] {
    this.buffer += text.replace(/\r\n?/g, '\n');
    const out: SseEvent[] = [];
    let idx: number;
    while ((idx = this.buffer.indexOf('\n\n')) !== -1) {
      const raw = this.buffer.slice(0, idx);
      this.buffer = this.buffer.slice(idx + 2);
      const ev = parseBlock(raw);
      if (ev) out.push(ev);
    }
    return out;
  }

  flush(): SseEvent[] {
    const raw = this.buffer.trim();
    this.buffer = '';
    const ev = raw ? parseBlock(raw) : null;
    return ev ? [ev] : [];
  }
}

function parseBlock(raw: string): SseEvent | null {
  let event = 'message';
  const data: string[] = [];
  for (const line of raw.split('\n')) {
    if (line.startsWith(':')) continue; // comment / keep-alive
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
  }
  return data.length ? { event, data: data.join('\n') } : null;
}
