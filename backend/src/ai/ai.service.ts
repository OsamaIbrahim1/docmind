import { Injectable } from '@nestjs/common';
import { Provider, getEnv } from '../config/env';
import { AiProvider, ChatTurn, EmbedKind } from './ai.types';
import { GeminiService } from './gemini.service';
import { OllamaService } from './ollama.service';
import { OpenAiCompatService } from './openai-compat.service';

/**
 * The rest of the app talks only to this class. Embeddings and chat can use different providers,
 * for example local Ollama for embeddings and Groq for fast answers.
 */
@Injectable()
export class AiService {
  constructor(
    private readonly gemini: GeminiService,
    private readonly ollama: OllamaService,
    private readonly openai: OpenAiCompatService,
  ) {}

  private pick(name: Provider): AiProvider {
    return name === 'ollama' ? this.ollama : name === 'openai' ? this.openai : this.gemini;
  }

  embeddingId(): string {
    return this.pick(getEnv().EMBED_PROVIDER).embeddingId();
  }

  embed(texts: string[], kind: EmbedKind): Promise<number[][]> {
    return this.pick(getEnv().EMBED_PROVIDER).embed(texts, kind);
  }

  streamChat(system: string, turns: ChatTurn[], signal?: AbortSignal): AsyncGenerator<string> {
    return this.pick(getEnv().CHAT_PROVIDER).streamChat(system, turns, signal);
  }
}
