export interface PageText {
  page: number;
  text: string;
}

export interface Chunk {
  index: number;
  page: number;
  content: string;
}

export interface ChunkOptions {
  /** Target size in characters (about 250 tokens at 1000). */
  size?: number;
  /** Characters repeated at the start of the next chunk so a sentence cut in half is still found. */
  overlap?: number;
}

export function normalizeText(text: string): string {
  return text
    .replace(/\u0000/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Looks for a natural break (paragraph, line, sentence, word) in the last 25% of the window. */
function findBreak(text: string, start: number, end: number): number {
  const windowStart = start + Math.floor((end - start) * 0.75);
  const slice = text.slice(windowStart, end);
  for (const sep of ['\n\n', '\n', '. ', '? ', '! ', '؟ ', ' ']) {
    const i = slice.lastIndexOf(sep);
    if (i !== -1) return windowStart + i + sep.length;
  }
  return end;
}

/**
 * Splits page text into overlapping chunks. A chunk never crosses a page boundary,
 * so a citation like "page 4" is always exact.
 */
export function chunkPages(pages: PageText[], opts: ChunkOptions = {}): Chunk[] {
  const size = opts.size ?? 1000;
  const overlap = opts.overlap ?? 150;
  if (size < 100) throw new Error('size must be at least 100');
  if (overlap < 0 || overlap >= size / 2) throw new Error('overlap must be between 0 and size / 2');

  const chunks: Chunk[] = [];
  for (const { page, text: raw } of pages) {
    const text = normalizeText(raw);
    if (!text) continue;

    let start = 0;
    while (start < text.length) {
      let end = Math.min(start + size, text.length);
      if (end < text.length) end = findBreak(text, start, end);

      const content = text.slice(start, end).trim();
      if (content) chunks.push({ index: chunks.length, page, content });

      if (end >= text.length) break;
      // Always move forward, even if the break point is very close to `start`.
      start = Math.max(end - overlap, start + 1);
    }
  }
  return chunks;
}
