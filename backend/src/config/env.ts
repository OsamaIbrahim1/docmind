import 'dotenv/config';

export type Provider = 'gemini' | 'ollama' | 'openai';

export interface Env {
  NODE_ENV: string;
  PORT: number;
  DATABASE_URL: string;
  JWT_SECRET: string;
  JWT_EXPIRES_SECONDS: number;
  GEMINI_API_KEY: string;
  GEMINI_CHAT_MODEL: string;
  GEMINI_EMBED_MODEL: string;
  EMBED_PROVIDER: Provider;
  CHAT_PROVIDER: Provider;
  OLLAMA_URL: string;
  OLLAMA_EMBED_MODEL: string;
  OLLAMA_CHAT_MODEL: string;
  OPENAI_BASE_URL: string;
  OPENAI_API_KEY: string;
  OPENAI_CHAT_MODEL: string;
  OPENAI_EMBED_MODEL: string;
  /** Optional: a different service for embeddings than for chat (e.g. chat on Groq, embeddings on Jina). */
  OPENAI_EMBED_BASE_URL: string;
  OPENAI_EMBED_API_KEY: string;
  /** Sent as `dimensions` when set (providers that can shrink their output, e.g. text-embedding-3, Jina). 0 = do not send. */
  OPENAI_EMBED_DIMENSIONS: number;
  /** "passage,query" task names for providers that want one (Jina: retrieval.passage,retrieval.query). Empty = do not send. */
  OPENAI_EMBED_TASKS: string;
  CORS_ORIGIN: string;
  MAX_UPLOAD_MB: number;
  MAX_DOCS_PER_USER: number;
  MAX_CHUNKS_PER_DOC: number;
  RETRIEVAL_TOP_K: number;
  RETRIEVAL_MAX_DISTANCE: number;
}

function int(src: NodeJS.ProcessEnv, key: string, def: number, min: number, max: number): number {
  const raw = src[key];
  if (raw === undefined || raw === '') return def;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new Error(`${key} must be a number between ${min} and ${max}`);
  }
  return n;
}

function provider(src: NodeJS.ProcessEnv, key: string): Provider {
  const v = (src[key] || 'gemini').toLowerCase();
  if (v !== 'gemini' && v !== 'ollama' && v !== 'openai') {
    throw new Error(`${key} must be one of: gemini, ollama, openai`);
  }
  return v;
}

function embedTasks(raw: string | undefined): string {
  const v = (raw || '').trim();
  if (!v) return '';
  if (v.split(',').filter((x) => x.trim()).length !== 2) {
    throw new Error('OPENAI_EMBED_TASKS must be two names separated by a comma: "<for documents>,<for questions>"');
  }
  return v.split(',').map((x) => x.trim()).join(',');
}

/** Pure on purpose: takes the environment as an argument so it can be unit tested. */
export function loadEnv(src: NodeJS.ProcessEnv = process.env): Env {
  const NODE_ENV = src.NODE_ENV || 'development';
  const missing: string[] = [];
  const need = (key: string): string => {
    const v = src[key];
    if (!v) missing.push(key);
    return v || '';
  };

  const DATABASE_URL = need('DATABASE_URL');
  const JWT_SECRET = need('JWT_SECRET');
  const EMBED_PROVIDER = provider(src, 'EMBED_PROVIDER');
  const CHAT_PROVIDER = provider(src, 'CHAT_PROVIDER');
  const uses = (p: Provider) => EMBED_PROVIDER === p || CHAT_PROVIDER === p;

  // Only ask for the settings of providers that are actually selected.
  const GEMINI_API_KEY = NODE_ENV === 'test' ? src.GEMINI_API_KEY || 'test' : uses('gemini') ? need('GEMINI_API_KEY') : src.GEMINI_API_KEY || '';
  const embedElsewhere = !!src.OPENAI_EMBED_BASE_URL; // embeddings use their own base URL and key
  const needsShared = CHAT_PROVIDER === 'openai' || (EMBED_PROVIDER === 'openai' && !embedElsewhere);
  const OPENAI_BASE_URL = needsShared ? need('OPENAI_BASE_URL') : src.OPENAI_BASE_URL || '';
  const OPENAI_API_KEY = needsShared ? need('OPENAI_API_KEY') : src.OPENAI_API_KEY || '';
  const OPENAI_EMBED_BASE_URL = EMBED_PROVIDER === 'openai' && embedElsewhere ? need('OPENAI_EMBED_BASE_URL') : src.OPENAI_EMBED_BASE_URL || '';
  const OPENAI_EMBED_API_KEY = EMBED_PROVIDER === 'openai' && embedElsewhere ? need('OPENAI_EMBED_API_KEY') : src.OPENAI_EMBED_API_KEY || '';
  const OPENAI_CHAT_MODEL = CHAT_PROVIDER === 'openai' ? need('OPENAI_CHAT_MODEL') : src.OPENAI_CHAT_MODEL || '';
  const OPENAI_EMBED_MODEL = EMBED_PROVIDER === 'openai' ? need('OPENAI_EMBED_MODEL') : src.OPENAI_EMBED_MODEL || '';
  if (missing.length) throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  if (JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');

  return {
    NODE_ENV,
    PORT: int(src, 'PORT', 3000, 1, 65535),
    DATABASE_URL,
    JWT_SECRET,
    JWT_EXPIRES_SECONDS: int(src, 'JWT_EXPIRES_SECONDS', 3600, 60, 60 * 60 * 24 * 30),
    GEMINI_API_KEY,
    GEMINI_CHAT_MODEL: src.GEMINI_CHAT_MODEL || 'gemini-2.5-flash',
    GEMINI_EMBED_MODEL: src.GEMINI_EMBED_MODEL || 'gemini-embedding-001',
    EMBED_PROVIDER,
    CHAT_PROVIDER,
    OLLAMA_URL: (src.OLLAMA_URL || 'http://localhost:11434').replace(/\/+$/, ''),
    OLLAMA_EMBED_MODEL: src.OLLAMA_EMBED_MODEL || 'nomic-embed-text',
    OLLAMA_CHAT_MODEL: src.OLLAMA_CHAT_MODEL || 'llama3.2',
    OPENAI_BASE_URL: OPENAI_BASE_URL.replace(/\/+$/, ''),
    OPENAI_API_KEY,
    OPENAI_CHAT_MODEL,
    OPENAI_EMBED_MODEL,
    OPENAI_EMBED_BASE_URL: OPENAI_EMBED_BASE_URL.replace(/\/+$/, ''),
    OPENAI_EMBED_API_KEY,
    OPENAI_EMBED_DIMENSIONS: int(src, 'OPENAI_EMBED_DIMENSIONS', 0, 0, 4096),
    OPENAI_EMBED_TASKS: embedTasks(src.OPENAI_EMBED_TASKS),
    CORS_ORIGIN: src.CORS_ORIGIN || 'http://localhost:3001',
    MAX_UPLOAD_MB: int(src, 'MAX_UPLOAD_MB', 10, 1, 50),
    MAX_DOCS_PER_USER: int(src, 'MAX_DOCS_PER_USER', 20, 1, 1000),
    MAX_CHUNKS_PER_DOC: int(src, 'MAX_CHUNKS_PER_DOC', 400, 1, 5000),
    RETRIEVAL_TOP_K: int(src, 'RETRIEVAL_TOP_K', 6, 1, 20),
    RETRIEVAL_MAX_DISTANCE: int(src, 'RETRIEVAL_MAX_DISTANCE', 0.6, 0.05, 2),
  };
}

let cached: Env | undefined;
export function getEnv(): Env {
  return (cached ??= loadEnv());
}
