/**
 * Incremental parser for a Server-Sent Events stream (what Gemini returns with ?alt=sse).
 * Feed it text as it arrives; it returns the complete `data:` payloads found so far.
 */
export class SseParser {
  private buffer = '';

  feed(text: string): string[] {
    this.buffer += text.replace(/\r\n?/g, '\n');
    const events: string[] = [];
    let idx: number;
    while ((idx = this.buffer.indexOf('\n\n')) !== -1) {
      const raw = this.buffer.slice(0, idx);
      this.buffer = this.buffer.slice(idx + 2);
      const data = raw
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).replace(/^ /, ''))
        .join('\n');
      if (data) events.push(data);
    }
    return events;
  }

  /** Whatever is left when the stream closes without a final blank line. */
  flush(): string[] {
    const rest = this.buffer.trim();
    this.buffer = '';
    if (!rest) return [];
    const data = rest
      .split('\n')
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).replace(/^ /, ''))
      .join('\n');
    return data ? [data] : [];
  }
}

/** Pulls the text out of one Gemini streamGenerateContent event. */
export function extractGeminiText(eventData: string): string {
  let json: any;
  try {
    json = JSON.parse(eventData);
  } catch {
    return '';
  }
  const parts = json?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts.map((p: any) => (typeof p?.text === 'string' ? p.text : '')).join('');
}
