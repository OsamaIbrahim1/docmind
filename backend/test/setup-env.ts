// Runs before the app is loaded. These tests use a real PostgreSQL + pgvector database but a fake AI,
// so they never call Gemini/Ollama and never need an API key.
//
// Create the database once:  docker compose exec db psql -U docmind -c "CREATE DATABASE docmind_test"
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://docmind:docmind@localhost:15433/docmind_test';
process.env.JWT_SECRET = 'e2e-only-secret-that-is-long-enough-1234567890';
process.env.EMBED_PROVIDER = 'ollama';
process.env.CHAT_PROVIDER = 'ollama';
process.env.RETRIEVAL_MAX_DISTANCE = '0.9';
process.env.MAX_DOCS_PER_USER = '5';
process.env.NODE_ENV = 'test';
