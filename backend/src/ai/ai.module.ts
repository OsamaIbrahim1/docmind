import { Global, Module } from '@nestjs/common';
import { AiService } from './ai.service';
import { GeminiService } from './gemini.service';
import { OllamaService } from './ollama.service';
import { OpenAiCompatService } from './openai-compat.service';

@Global()
@Module({
  providers: [GeminiService, OllamaService, OpenAiCompatService, AiService],
  exports: [AiService],
})
export class AiModule {}
