import { chunkPages, normalizeText } from './chunker';

describe('normalizeText', () => {
  it('collapses whitespace and removes NUL bytes', () => {
    expect(normalizeText('a \t b\u0000\r\n\r\n\r\n\r\nc')).toBe('a b\n\nc');
  });
});

describe('chunkPages', () => {
  const sentence = 'The quick brown fox jumps over the lazy dog. ';

  it('returns nothing for empty pages', () => {
    expect(chunkPages([{ page: 1, text: '   \n ' }])).toEqual([]);
  });

  it('keeps short text as one chunk with its page number', () => {
    const chunks = chunkPages([{ page: 3, text: 'Hello world.' }]);
    expect(chunks).toEqual([{ index: 0, page: 3, content: 'Hello world.' }]);
  });

  it('never exceeds the size and numbers chunks in order', () => {
    const chunks = chunkPages([{ page: 1, text: sentence.repeat(200) }], { size: 500, overlap: 50 });
    expect(chunks.length).toBeGreaterThan(5);
    chunks.forEach((c, i) => {
      expect(c.index).toBe(i);
      expect(c.content.length).toBeLessThanOrEqual(500);
    });
  });

  it('overlaps consecutive chunks', () => {
    const text = Array.from({ length: 120 }, (_, i) => `Sentence number ${i}.`).join(' ');
    const chunks = chunkPages([{ page: 1, text }], { size: 300, overlap: 80 });
    for (let i = 1; i < chunks.length; i++) {
      const tail = chunks[i - 1].content.slice(-40);
      const probe = tail.split(' ').slice(-2).join(' ');
      expect(chunks[i].content).toContain(probe);
    }
  });

  it('does not cross page boundaries', () => {
    const chunks = chunkPages([
      { page: 1, text: 'Alpha ' .repeat(300) },
      { page: 2, text: 'Beta '.repeat(300) },
    ], { size: 400, overlap: 40 });
    for (const c of chunks) {
      if (c.page === 1) expect(c.content).not.toContain('Beta');
      if (c.page === 2) expect(c.content).not.toContain('Alpha');
    }
    expect(new Set(chunks.map((c) => c.page))).toEqual(new Set([1, 2]));
  });

  it('terminates on text with no spaces at all', () => {
    const chunks = chunkPages([{ page: 1, text: 'x'.repeat(5000) }], { size: 500, overlap: 100 });
    expect(chunks.length).toBeGreaterThan(9);
    expect(chunks.every((c) => c.content.length <= 500)).toBe(true);
  });

  it('handles Arabic text', () => {
    const text = 'هذا نص عربي للاختبار. '.repeat(100);
    const chunks = chunkPages([{ page: 1, text }], { size: 300, overlap: 30 });
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].content.startsWith('هذا')).toBe(true);
  });

  it('rejects invalid options', () => {
    expect(() => chunkPages([], { size: 10 })).toThrow();
    expect(() => chunkPages([], { size: 500, overlap: 400 })).toThrow();
  });
});
