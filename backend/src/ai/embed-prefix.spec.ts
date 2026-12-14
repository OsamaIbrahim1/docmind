import { withEmbedPrefix } from './embed-prefix';

describe('withEmbedPrefix', () => {
  it('uses the nomic prefixes', () => {
    expect(withEmbedPrefix('nomic-embed-text', 'query', 'hi')).toBe('search_query: hi');
    expect(withEmbedPrefix('nomic-embed-text:latest', 'document', 'hi')).toBe('search_document: hi');
  });
  it('uses the embeddinggemma prompts', () => {
    expect(withEmbedPrefix('embeddinggemma', 'query', 'hi')).toBe('task: search result | query: hi');
    expect(withEmbedPrefix('embeddinggemma', 'document', 'hi')).toBe('title: none | text: hi');
  });
  it('leaves other models unchanged', () => {
    expect(withEmbedPrefix('text-embedding-3-small', 'query', 'hi')).toBe('hi');
  });
});
