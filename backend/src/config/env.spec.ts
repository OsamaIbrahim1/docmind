import { loadEnv } from './env';

const base = {
  DATABASE_URL: 'postgres://u:p@localhost:15433/db',
  JWT_SECRET: 'x'.repeat(32),
  GEMINI_API_KEY: 'key',
};

describe('loadEnv', () => {
  it('applies defaults', () => {
    const env = loadEnv({ ...base });
    expect(env.PORT).toBe(3000);
    expect(env.MAX_UPLOAD_MB).toBe(10);
    expect(env.GEMINI_EMBED_MODEL).toBe('gemini-embedding-001');
  });

  it('lists every missing required variable', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL, JWT_SECRET, GEMINI_API_KEY/);
  });

  it('rejects a short JWT secret', () => {
    expect(() => loadEnv({ ...base, JWT_SECRET: 'short' })).toThrow(/at least 32/);
  });

  it('rejects out-of-range numbers', () => {
    expect(() => loadEnv({ ...base, PORT: '99999' })).toThrow(/PORT/);
    expect(() => loadEnv({ ...base, MAX_UPLOAD_MB: 'abc' })).toThrow(/MAX_UPLOAD_MB/);
  });

  it('does not require the Gemini key in tests', () => {
    const env = loadEnv({ DATABASE_URL: base.DATABASE_URL, JWT_SECRET: base.JWT_SECRET, NODE_ENV: 'test' });
    expect(env.GEMINI_API_KEY).toBe('test');
  });

  it('does not need a Gemini key when both providers are Ollama', () => {
    const env = loadEnv({
      DATABASE_URL: base.DATABASE_URL,
      JWT_SECRET: base.JWT_SECRET,
      EMBED_PROVIDER: 'ollama',
      CHAT_PROVIDER: 'ollama',
    });
    expect(env.OLLAMA_EMBED_MODEL).toBe('nomic-embed-text');
    expect(env.OLLAMA_URL).toBe('http://localhost:11434');
  });

  it('still needs the Gemini key when only one provider is Gemini', () => {
    expect(() =>
      loadEnv({ DATABASE_URL: base.DATABASE_URL, JWT_SECRET: base.JWT_SECRET, EMBED_PROVIDER: 'ollama', CHAT_PROVIDER: 'gemini' }),
    ).toThrow(/GEMINI_API_KEY/);
  });

  it('asks for the OpenAI-compatible settings only when selected', () => {
    const common = { DATABASE_URL: base.DATABASE_URL, JWT_SECRET: base.JWT_SECRET, EMBED_PROVIDER: 'ollama', CHAT_PROVIDER: 'openai' };
    expect(() => loadEnv(common)).toThrow(/OPENAI_BASE_URL, OPENAI_API_KEY, OPENAI_CHAT_MODEL/);
    const ok = loadEnv({
      ...common,
      OPENAI_BASE_URL: 'https://api.groq.com/openai/v1/',
      OPENAI_API_KEY: 'k',
      OPENAI_CHAT_MODEL: 'm',
    });
    expect(ok.OPENAI_BASE_URL).toBe('https://api.groq.com/openai/v1');
  });

  it('reads the optional embedding dimensions and task names', () => {
    const e = loadEnv({ ...base, OPENAI_EMBED_DIMENSIONS: '768', OPENAI_EMBED_TASKS: ' retrieval.passage , retrieval.query ' });
    expect(e.OPENAI_EMBED_DIMENSIONS).toBe(768);
    expect(e.OPENAI_EMBED_TASKS).toBe('retrieval.passage,retrieval.query');
    expect(loadEnv(base).OPENAI_EMBED_DIMENSIONS).toBe(0);
    expect(loadEnv(base).OPENAI_EMBED_TASKS).toBe('');
    expect(() => loadEnv({ ...base, OPENAI_EMBED_TASKS: 'only-one' })).toThrow(/OPENAI_EMBED_TASKS/);
  });

  it('lets embeddings use a different service than chat', () => {
    const e = loadEnv({
      ...base,
      EMBED_PROVIDER: 'openai',
      CHAT_PROVIDER: 'openai',
      OPENAI_BASE_URL: 'https://chat.example/v1',
      OPENAI_API_KEY: 'chat-key',
      OPENAI_CHAT_MODEL: 'c',
      OPENAI_EMBED_BASE_URL: 'https://embed.example/v1/',
      OPENAI_EMBED_API_KEY: 'embed-key',
      OPENAI_EMBED_MODEL: 'e',
    });
    expect(e.OPENAI_EMBED_BASE_URL).toBe('https://embed.example/v1');
    // embeddings on their own service need their own key
    expect(() =>
      loadEnv({ ...base, EMBED_PROVIDER: 'openai', CHAT_PROVIDER: 'ollama', OPENAI_EMBED_BASE_URL: 'https://e/v1', OPENAI_EMBED_MODEL: 'e' }),
    ).toThrow(/OPENAI_EMBED_API_KEY/);
    // embeddings only, on the shared settings
    expect(() => loadEnv({ ...base, EMBED_PROVIDER: 'openai', CHAT_PROVIDER: 'ollama', OPENAI_EMBED_MODEL: 'e' })).toThrow(/OPENAI_BASE_URL/);
  });

  it('rejects an unknown provider', () => {
    expect(() => loadEnv({ ...base, CHAT_PROVIDER: 'claude' })).toThrow(/CHAT_PROVIDER must be one of/);
  });
});
