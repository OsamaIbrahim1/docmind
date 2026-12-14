import { EmbedKind } from './ai.types';

/**
 * Some embedding models were trained with a short instruction in front of the text, and search quality
 * drops without it. Others take no prefix. Chosen by model name.
 */
export function withEmbedPrefix(model: string, kind: EmbedKind, text: string): string {
  const m = model.toLowerCase();
  if (m.includes('nomic')) return `${kind === 'query' ? 'search_query' : 'search_document'}: ${text}`;
  if (m.includes('embeddinggemma')) {
    return kind === 'query' ? `task: search result | query: ${text}` : `title: none | text: ${text}`;
  }
  return text;
}
