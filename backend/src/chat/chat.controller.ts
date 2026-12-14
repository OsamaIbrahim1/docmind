import { Body, Controller, Delete, Get, HttpCode, Logger, Param, ParseUUIDPipe, Post, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import { AuthUser, CurrentUser } from '../common/current-user';
import { AskDto } from './chat.dto';
import { ChatService } from './chat.service';

function send(res: Response, event: string, data: unknown) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

@ApiTags('Chat')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller()
export class ChatController {
  private readonly logger = new Logger(ChatController.name);

  constructor(private readonly chat: ChatService) {}

  /**
   * Streams the answer as Server-Sent Events:
   * `sources` (once, first), `token` (many), `done` (once) or `error`.
   */
  @Post('chat')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async ask(@CurrentUser() user: AuthUser, @Body() dto: AskDto, @Res() res: Response) {
    // Validation, ownership checks and retrieval run before the stream opens, so their errors are plain JSON.
    const prepared = await this.chat.prepare(user.id, dto);

    res.status(200).set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no', // tells nginx not to buffer the stream
    });
    res.flushHeaders();

    const abort = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) abort.abort();
    });

    send(res, 'sources', { conversationId: prepared.conversationId, sources: prepared.sources });

    let answer = '';
    try {
      for await (const token of this.chat.answer(dto, prepared, abort.signal)) {
        answer += token;
        send(res, 'token', { text: token });
      }
      if (answer) await this.chat.save(prepared.conversationId, dto.question, answer, prepared.sources);
      send(res, 'done', { conversationId: prepared.conversationId });
    } catch (err: any) {
      if (!abort.signal.aborted) {
        this.logger.warn(`Chat stream failed: ${err?.message}`);
        send(res, 'error', { message: 'The AI service is busy or unavailable. Please try again in a minute.' });
      }
    } finally {
      res.end();
    }
  }

  @Get('conversations')
  list(@CurrentUser() user: AuthUser) {
    return this.chat.listConversations(user.id);
  }

  @Get('conversations/:id/messages')
  messages(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.chat.messages(user.id, id);
  }

  @Delete('conversations/:id')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.chat.removeConversation(user.id, id);
  }
}
