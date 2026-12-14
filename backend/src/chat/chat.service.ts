import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { AiService } from '../ai/ai.service';
import { ChatTurn } from '../ai/ai.types';
import { toVectorLiteral } from '../ai/vector';
import { getEnv } from '../config/env';
import { DbService } from '../db/db.service';
import { SYSTEM_PROMPT, SourceChunk, buildUserPrompt } from './prompt';
import { AskDto } from './chat.dto';

export interface Source {
  n: number;
  documentId: string;
  filename: string;
  page: number;
  chunkIndex: number;
  snippet: string;
  distance: number;
}

export interface Prepared {
  conversationId: string;
  sources: Source[];
  turns: ChatTurn[];
  fullContent: SourceChunk[];
}

export const NOT_FOUND_ANSWER = "I couldn't find anything about that in your documents.";

@Injectable()
export class ChatService {
  constructor(private readonly db: DbService, private readonly ai: AiService) {}

  /** Everything that can fail with a normal HTTP error happens here, before the stream starts. */
  async prepare(userId: string, dto: AskDto): Promise<Prepared> {
    if (dto.documentId) {
      const { rows } = await this.db.query('SELECT status, embedding_model FROM documents WHERE id = $1 AND user_id = $2', [
        dto.documentId,
        userId,
      ]);
      if (!rows[0]) throw new NotFoundException('Document not found');
      if (rows[0].status !== 'ready') throw new ConflictException('This document is not ready yet');
      if (rows[0].embedding_model !== this.ai.embeddingId()) {
        throw new ConflictException('This document was indexed with a different AI model. Delete it and upload it again.');
      }
    }

    let conversationId = dto.conversationId;
    let history: ChatTurn[] = [];
    if (conversationId) {
      const { rows } = await this.db.query('SELECT id FROM conversations WHERE id = $1 AND user_id = $2', [conversationId, userId]);
      if (!rows[0]) throw new NotFoundException('Conversation not found');
      const { rows: msgs } = await this.db.query<{ role: 'user' | 'assistant'; content: string }>(
        'SELECT role, content FROM messages WHERE conversation_id = $1 ORDER BY id DESC LIMIT 6',
        [conversationId],
      );
      history = msgs.reverse().map((m) => ({ role: m.role === 'user' ? 'user' : 'model', text: m.content }));
    } else {
      const { rows } = await this.db.query<{ id: string }>(
        'INSERT INTO conversations (user_id, document_id, title) VALUES ($1, $2, $3) RETURNING id',
        [userId, dto.documentId ?? null, dto.question.slice(0, 60)],
      );
      conversationId = rows[0].id;
    }

    const [queryVector] = await this.ai.embed([dto.question], 'query');
    const env = getEnv();
    // user_id is always in the WHERE clause: one user can never retrieve another user's text.
    const { rows } = await this.db.query<{
      document_id: string; filename: string; page: number; chunk_index: number; content: string; distance: number;
    }>(
      `SELECT c.document_id, d.filename, c.page, c.chunk_index, c.content, (c.embedding <=> $1::vector) AS distance
         FROM chunks c JOIN documents d ON d.id = c.document_id
        WHERE c.user_id = $2 AND ($3::uuid IS NULL OR c.document_id = $3::uuid) AND d.embedding_model = $5
        ORDER BY c.embedding <=> $1::vector
        LIMIT $4`,
      // embedding_model: only compare vectors made by the same model as the question's vector.
      [toVectorLiteral(queryVector), userId, dto.documentId ?? null, env.RETRIEVAL_TOP_K, this.ai.embeddingId()],
    );

    const relevant = rows.filter((r) => Number(r.distance) <= env.RETRIEVAL_MAX_DISTANCE);
    const sources: Source[] = relevant.map((r, i) => ({
      n: i + 1,
      documentId: r.document_id,
      filename: r.filename,
      page: r.page,
      chunkIndex: r.chunk_index,
      snippet: r.content.slice(0, 200),
      distance: Math.round(Number(r.distance) * 1000) / 1000,
    }));
    const fullContent: SourceChunk[] = relevant.map((r) => ({ filename: r.filename, page: r.page, content: r.content }));

    return { conversationId: conversationId!, sources, fullContent, turns: history };
  }

  /** Yields the answer text. With no relevant sources it answers locally and never calls the model. */
  async *answer(dto: AskDto, prepared: Prepared, signal: AbortSignal): AsyncGenerator<string> {
    if (prepared.sources.length === 0) {
      yield NOT_FOUND_ANSWER;
      return;
    }
    const turns: ChatTurn[] = [
      ...prepared.turns,
      { role: 'user', text: buildUserPrompt(dto.question, prepared.fullContent) },
    ];
    yield* this.ai.streamChat(SYSTEM_PROMPT, turns, signal);
  }

  async save(conversationId: string, question: string, answer: string, sources: Source[]) {
    await this.db.tx(async (client) => {
      await client.query("INSERT INTO messages (conversation_id, role, content) VALUES ($1, 'user', $2)", [conversationId, question]);
      await client.query(
        "INSERT INTO messages (conversation_id, role, content, sources) VALUES ($1, 'assistant', $2, $3::jsonb)",
        [conversationId, answer, JSON.stringify(sources)],
      );
    });
  }

  async listConversations(userId: string) {
    const { rows } = await this.db.query(
      'SELECT id, document_id, title, created_at FROM conversations WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50',
      [userId],
    );
    return rows;
  }

  async messages(userId: string, conversationId: string) {
    const { rows: conv } = await this.db.query('SELECT id FROM conversations WHERE id = $1 AND user_id = $2', [conversationId, userId]);
    if (!conv[0]) throw new NotFoundException('Conversation not found');
    const { rows } = await this.db.query(
      'SELECT id, role, content, sources, created_at FROM messages WHERE conversation_id = $1 ORDER BY id',
      [conversationId],
    );
    return rows;
  }

  async removeConversation(userId: string, id: string) {
    const { rowCount } = await this.db.query('DELETE FROM conversations WHERE id = $1 AND user_id = $2', [id, userId]);
    if (!rowCount) throw new NotFoundException('Conversation not found');
  }
}
