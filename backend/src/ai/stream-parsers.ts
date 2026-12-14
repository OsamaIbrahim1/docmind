/** Ollama streams one JSON object per line (NDJSON). */
export class NdjsonParser {
  private buffer = '';

  feed(text: string): string[] {
    this.buffer += text;
    const lines = this.buffer.split('\n');
    this.buffer = lines.pop() ?? '';
    return lines.map((l) => l.trim()).filter(Boolean);
  }

  flush(): string[] {
    const rest = this.buffer.trim();
    this.buffer = '';
    return rest ? [rest] : [];
  }
}

/** One line of Ollama /api/chat streaming. */
export function extractOllamaText(line: string): { text: string; done: boolean } {
  try {
    const j = JSON.parse(line);
    return { text: typeof j?.message?.content === 'string' ? j.message.content : '', done: j?.done === true };
  } catch {
    return { text: '', done: false };
  }
}

/** One `data:` payload of an OpenAI-compatible chat stream (Groq, OpenRouter, Mistral...). "[DONE]" ends it. */
export function extractOpenAiDelta(data: string): string {
  if (data.trim() === '[DONE]') return '';
  try {
    const content = JSON.parse(data)?.choices?.[0]?.delta?.content;
    return typeof content === 'string' ? content : '';
  } catch {
    return '';
  }
}
