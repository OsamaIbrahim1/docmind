import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { getEnv } from '../config/env';
import { AiProvider, ChatTurn, EmbedKind } from './ai.types';
import { AiHttpError, postWithRetry } from './http';
import { SseParser, extractGeminiText } from './sse-parser';
import { EMBEDDING_DIMENSIONS, l2Normalize } from './vector';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const BATCH_SIZE = 50;

@Injectable()
export class GeminiService implements AiProvider {
  embeddingId(): string {
    return `gemini:${getEnv().GEMINI_EMBED_MODEL}:${EMBEDDING_DIMENSIONS}`;
  }

  private headers() {
    // The key goes in a header, never in the URL, so it does not end up in logs.
    return { 'x-goog-api-key': getEnv().GEMINI_API_KEY };
  }

  /** gemini-embedding-001 takes the task as a field; newer models take it as a text prefix. */
  private embedRequest(text: string, kind: EmbedKind) {
    const model = getEnv().GEMINI_EMBED_MODEL;
    const usesTaskType = model === 'gemini-embedding-001';
    const prefixed =
      usesTaskType ? text : kind === 'query' ? `task: question answering | query: ${text}` : `title: none | text: ${text}`;
    return {
      model: `models/${model}`,
      content: { parts: [{ text: prefixed }] },
      outputDimensionality: EMBEDDING_DIMENSIONS,
      ...(usesTaskType ? { taskType: kind === 'query' ? 'RETRIEVAL_QUERY' : 'RETRIEVAL_DOCUMENT' } : {}),
    };
  }

  async embed(texts: string[], kind: EmbedKind): Promise<number[][]> {
    const model = getEnv().GEMINI_EMBED_MODEL;
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const batch = texts.slice(i, i + BATCH_SIZE);
      const res = await postWithRetry(
        `${BASE}/models/${model}:batchEmbedContents`,
        this.headers(),
        { requests: batch.map((t) => this.embedRequest(t, kind)) },
        { label: 'Gemini' },
      );
      const json: any = await res.json();
      const embeddings: Array<{ values: number[] }> = json?.embeddings ?? [];
      if (embeddings.length !== batch.length) throw new AiHttpError('Gemini: unexpected embeddings response');
      for (const e of embeddings) {
        if (!Array.isArray(e.values) || e.values.length !== EMBEDDING_DIMENSIONS) {
          throw new AiHttpError(`Gemini: expected ${EMBEDDING_DIMENSIONS} dimensions, got ${e.values?.length}`);
        }
        out.push(l2Normalize(e.values));
      }
    }
    return out;
  }

  async *streamChat(system: string, turns: ChatTurn[], signal?: AbortSignal): AsyncGenerator<string> {
    const model = getEnv().GEMINI_CHAT_MODEL;
    const res = await postWithRetry(
      `${BASE}/models/${model}:streamGenerateContent?alt=sse`,
      this.headers(),
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
        generationConfig: { temperature: 0.2, maxOutputTokens: 1024 },
      },
      { label: 'Gemini', signal },
    );
    if (!res.body) throw new ServiceUnavailableException('Empty response from the AI service');

    const parser = new SseParser();
    const decoder = new TextDecoder();
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      for (const data of parser.feed(decoder.decode(chunk, { stream: true }))) {
        const text = extractGeminiText(data);
        if (text) yield text;
      }
    }
    for (const data of parser.flush()) {
      const text = extractGeminiText(data);
      if (text) yield text;
    }
  }
}
