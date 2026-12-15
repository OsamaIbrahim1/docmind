import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AiService } from '../ai/ai.service';
import { toVectorLiteral } from '../ai/vector';
import { getEnv } from '../config/env';
import { DbService } from '../db/db.service';
import { chunkPages } from './chunker';
import { extractPages } from './extract';
import { detectFileKind, safeFilename, fixMultipartFilename } from './file-kind';

export interface DocumentRow {
  id: string;
  filename: string;
  mime: string;
  size_bytes: number;
  status: 'processing' | 'ready' | 'failed';
  error: string | null;
  page_count: number | null;
  chunk_count: number | null;
  created_at: string;
}

const COLUMNS = 'id, filename, mime, size_bytes, status, error, page_count, chunk_count, created_at';

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(private readonly db: DbService, private readonly ai: AiService) {}

  /** Validates and stores the document row, then processes it in the background. Returns immediately. */
  async create(userId: string, file: { originalname: string; buffer: Buffer; size: number }): Promise<DocumentRow> {
    const kind = detectFileKind(file.buffer, file.originalname);
    if (!kind) throw new BadRequestException('Only PDF, TXT and MD files are supported');

    const { rows: count } = await this.db.query<{ n: string }>('SELECT count(*) AS n FROM documents WHERE user_id = $1', [userId]);
    if (Number(count[0].n) >= getEnv().MAX_DOCS_PER_USER) {
      throw new ConflictException(`You can keep at most ${getEnv().MAX_DOCS_PER_USER} documents. Delete one first.`);
    }

    const { rows } = await this.db.query<DocumentRow>(
      `INSERT INTO documents (user_id, filename, mime, size_bytes) VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
      [userId, safeFilename(fixMultipartFilename(file.originalname)), kind === 'pdf' ? 'application/pdf' : 'text/plain', file.size],
    );
    const doc = rows[0];

    // Fire and forget. In production this would be a queue (BullMQ) so a restart cannot lose the job.
    void this.process(doc.id, userId, file.buffer, kind).catch((err) =>
      this.logger.error(`Unexpected error while processing ${doc.id}`, err?.stack),
    );
    return doc;
  }

  private async process(documentId: string, userId: string, buffer: Buffer, kind: 'pdf' | 'text') {
    try {
      const pages = await extractPages(buffer, kind);
      const chunks = chunkPages(pages);
      if (chunks.length === 0) {
        return this.fail(documentId, 'No readable text found (is this a scanned PDF?)');
      }
      const max = getEnv().MAX_CHUNKS_PER_DOC;
      if (chunks.length > max) {
        return this.fail(documentId, `Document is too large (${chunks.length} sections, the limit is ${max})`);
      }

      const embeddingId = this.ai.embeddingId();
      const vectors = await this.ai.embed(chunks.map((c) => c.content), 'document');

      await this.db.tx(async (client) => {
        for (let i = 0; i < chunks.length; i++) {
          const c = chunks[i];
          await client.query(
            'INSERT INTO chunks (document_id, user_id, chunk_index, page, content, embedding) VALUES ($1, $2, $3, $4, $5, $6::vector)',
            [documentId, userId, c.index, c.page, c.content, toVectorLiteral(vectors[i])],
          );
        }
        await client.query(
          "UPDATE documents SET status = 'ready', error = NULL, page_count = $2, chunk_count = $3, embedding_model = $4 WHERE id = $1",
          [documentId, pages.length, chunks.length, embeddingId],
        );
      });
    } catch (err: any) {
      if (err?.code === '23503') {
        // foreign key violation: the document (or its owner) was deleted while it was being processed. Nothing to save.
        this.logger.warn(`Document ${documentId} was deleted while processing, discarding the result`);
        return;
      }
      this.logger.error(`Processing ${documentId} failed: ${err?.message}`);
      await this.fail(documentId, 'Processing failed. Please try again in a minute.');
    }
  }

  private async fail(documentId: string, message: string) {
    await this.db.query("UPDATE documents SET status = 'failed', error = $2 WHERE id = $1", [documentId, message]);
  }

  async list(userId: string): Promise<DocumentRow[]> {
    const { rows } = await this.db.query<DocumentRow>(
      `SELECT ${COLUMNS} FROM documents WHERE user_id = $1 ORDER BY created_at DESC`,
      [userId],
    );
    return rows;
  }

  async get(userId: string, id: string): Promise<DocumentRow> {
    const { rows } = await this.db.query<DocumentRow>(`SELECT ${COLUMNS} FROM documents WHERE id = $1 AND user_id = $2`, [id, userId]);
    // Same 404 whether it does not exist or belongs to someone else.
    if (!rows[0]) throw new NotFoundException('Document not found');
    return rows[0];
  }

  async remove(userId: string, id: string): Promise<void> {
    const { rowCount } = await this.db.query('DELETE FROM documents WHERE id = $1 AND user_id = $2', [id, userId]);
    if (!rowCount) throw new NotFoundException('Document not found');
  }
}
