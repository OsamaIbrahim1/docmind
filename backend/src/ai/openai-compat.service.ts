import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { getEnv } from '../config/env';
import { AiProvider, ChatTurn, EmbedKind } from './ai.types';
import { withEmbedPrefix } from './embed-prefix';
import { AiHttpError, postWithRetry } from './http';
import { SseParser } from './sse-parser';
import { extractOpenAiDelta } from './stream-parsers';
import { EMBEDDING_DIMENSIONS, l2Normalize } from './vector';

const BATCH_SIZE = 32;

/**
 * Any service that speaks the OpenAI API: Groq, OpenRouter, Mistral, OpenAI itself and many more.
 * Set OPENAI_BASE_URL, OPENAI_API_KEY and the model names in .env.
 */
@Injectable()
export class OpenAiCompatService implements AiProvider {
  embeddingId(): string {
    return `openai:${getEnv().OPENAI_EMBED_MODEL}:${EMBEDDING_DIMENSIONS}`;
  }

  private headers(key = getEnv().OPENAI_API_KEY) {
    return { Authorization: `Bearer ${key}` };
  }

  async embed(texts: string[], kind: EmbedKind): Promise<number[][]> {
    const env = getEnv();
    const { OPENAI_EMBED_MODEL, OPENAI_EMBED_DIMENSIONS, OPENAI_EMBED_TASKS } = env;
    // Embeddings may live on a different service than chat (e.g. chat on Groq, embeddings on Jina).
    const baseUrl = env.OPENAI_EMBED_BASE_URL || env.OPENAI_BASE_URL;
    const apiKey = env.OPENAI_EMBED_BASE_URL ? env.OPENAI_EMBED_API_KEY : env.OPENAI_API_KEY;
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const batch = texts.slice(i, i + BATCH_SIZE);
      const res = await postWithRetry(
        `${baseUrl}/embeddings`,
        this.headers(apiKey),
        {
          model: OPENAI_EMBED_MODEL,
          input: batch.map((t) => withEmbedPrefix(OPENAI_EMBED_MODEL, kind, t)),
          // Models that can shrink their output (text-embedding-3, Jina v3 ...) need to be told. Others reject the field,
          // so it is sent only when OPENAI_EMBED_DIMENSIONS is set (text-embedding-3 is the one built-in exception).
          ...(OPENAI_EMBED_DIMENSIONS
            ? { dimensions: OPENAI_EMBED_DIMENSIONS }
            : OPENAI_EMBED_MODEL.startsWith('text-embedding-3')
              ? { dimensions: EMBEDDING_DIMENSIONS }
              : {}),
          ...(OPENAI_EMBED_TASKS ? { task: OPENAI_EMBED_TASKS.split(',')[kind === 'query' ? 1 : 0] } : {}),
        },
        { label: 'AI provider' },
      );
      const json: any = await res.json();
      const rows: Array<{ index: number; embedding: number[] }> = json?.data ?? [];
      if (rows.length !== batch.length) throw new AiHttpError('AI provider: unexpected embeddings response');
      rows.sort((a, b) => a.index - b.index);
      for (const row of rows) {
        if (!Array.isArray(row.embedding) || row.embedding.length !== EMBEDDING_DIMENSIONS) {
          throw new AiHttpError(
            `AI provider: model "${OPENAI_EMBED_MODEL}" returned ${row.embedding?.length} dimensions, this database needs ${EMBEDDING_DIMENSIONS}.`,
          );
        }
        out.push(l2Normalize(row.embedding));
      }
    }
    return out;
  }

  async *streamChat(system: string, turns: ChatTurn[], signal?: AbortSignal): AsyncGenerator<string> {
    const { OPENAI_BASE_URL, OPENAI_CHAT_MODEL } = getEnv();
    const res = await postWithRetry(
      `${OPENAI_BASE_URL}/chat/completions`,
      this.headers(),
      {
        model: OPENAI_CHAT_MODEL,
        stream: true,
        temperature: 0.2,
        max_tokens: 1024,
        messages: [
          { role: 'system', content: system },
          ...turns.map((t) => ({ role: t.role === 'model' ? 'assistant' : 'user', content: t.text })),
        ],
      },
      { label: 'AI provider', signal },
    );
    if (!res.body) throw new ServiceUnavailableException('Empty response from the AI service');

    const parser = new SseParser();
    const decoder = new TextDecoder();
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      for (const data of parser.feed(decoder.decode(chunk, { stream: true }))) {
        const text = extractOpenAiDelta(data);
        if (text) yield text;
      }
    }
    for (const data of parser.flush()) {
      const text = extractOpenAiDelta(data);
      if (text) yield text;
    }
  }
}
