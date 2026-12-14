import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { getEnv } from '../config/env';
import { AiProvider, ChatTurn, EmbedKind } from './ai.types';
import { withEmbedPrefix } from './embed-prefix';
import { AiHttpError, postWithRetry } from './http';
import { NdjsonParser, extractOllamaText } from './stream-parsers';
import { EMBEDDING_DIMENSIONS, l2Normalize } from './vector';

const BATCH_SIZE = 16;

/** Local models through Ollama (https://ollama.com). Free, no account, no key. */
@Injectable()
export class OllamaService implements AiProvider {
  embeddingId(): string {
    return `ollama:${getEnv().OLLAMA_EMBED_MODEL}:${EMBEDDING_DIMENSIONS}`;
  }

  async embed(texts: string[], kind: EmbedKind): Promise<number[][]> {
    const { OLLAMA_URL, OLLAMA_EMBED_MODEL } = getEnv();
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const batch = texts.slice(i, i + BATCH_SIZE);
      const res = await postWithRetry(
        `${OLLAMA_URL}/api/embed`,
        {},
        { model: OLLAMA_EMBED_MODEL, input: batch.map((t) => withEmbedPrefix(OLLAMA_EMBED_MODEL, kind, t)) },
        { label: 'Ollama', maxAttempts: 2 },
      );
      const json: any = await res.json();
      const embeddings: number[][] = json?.embeddings ?? [];
      if (embeddings.length !== batch.length) throw new AiHttpError('Ollama: unexpected embeddings response');
      for (const values of embeddings) {
        if (!Array.isArray(values) || values.length !== EMBEDDING_DIMENSIONS) {
          throw new AiHttpError(
            `Ollama: model "${OLLAMA_EMBED_MODEL}" returned ${values?.length} dimensions, this database needs ${EMBEDDING_DIMENSIONS}. Use nomic-embed-text or embeddinggemma.`,
          );
        }
        out.push(l2Normalize(values));
      }
    }
    return out;
  }

  async *streamChat(system: string, turns: ChatTurn[], signal?: AbortSignal): AsyncGenerator<string> {
    const { OLLAMA_URL, OLLAMA_CHAT_MODEL } = getEnv();
    const res = await postWithRetry(
      `${OLLAMA_URL}/api/chat`,
      {},
      {
        model: OLLAMA_CHAT_MODEL,
        stream: true,
        messages: [
          { role: 'system', content: system },
          ...turns.map((t) => ({ role: t.role === 'model' ? 'assistant' : 'user', content: t.text })),
        ],
        options: { temperature: 0.2, num_predict: 1024 },
      },
      { label: 'Ollama', signal, maxAttempts: 2 },
    );
    if (!res.body) throw new ServiceUnavailableException('Empty response from Ollama');

    const parser = new NdjsonParser();
    const decoder = new TextDecoder();
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      for (const line of parser.feed(decoder.decode(chunk, { stream: true }))) {
        const { text, done } = extractOllamaText(line);
        if (text) yield text;
        if (done) return;
      }
    }
    for (const line of parser.flush()) {
      const { text } = extractOllamaText(line);
      if (text) yield text;
    }
  }
}
