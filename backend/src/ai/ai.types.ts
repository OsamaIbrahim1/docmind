export type EmbedKind = 'document' | 'query';

export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

/** Every AI backend (Gemini, Ollama, OpenAI-compatible) implements this. */
export interface AiProvider {
  /** Identifies the embedding space, e.g. "ollama:nomic-embed-text:768". Stored per document. */
  embeddingId(): string;
  embed(texts: string[], kind: EmbedKind): Promise<number[][]>;
  streamChat(system: string, turns: ChatTurn[], signal?: AbortSignal): AsyncGenerator<string>;
}
