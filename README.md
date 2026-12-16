# DocMind

Upload a PDF or text file, then ask questions about it. Answers stream in word by word and every claim points back to the page it came from.

![Chat with citations](docs/chat-citations.png)

| Sign in | API docs (Swagger) |
| --- | --- |
| ![Sign in](docs/login.png) | ![Swagger](docs/swagger.png) |

**Live demo:** https://docmind-eight-lovat.vercel.app  (API docs: https://docmind-api-120l.onrender.com/docs)

The demo runs on free tiers (Vercel, Render, Neon, Groq, Cloudflare Workers AI). The API sleeps when idle, so the first request after a pause can take about a minute. The demo's embedding model is English-only, so upload English documents. Please do not upload private files: the demo is public. Deployment steps are in [DEPLOY.md](DEPLOY.md).

## How it works

```
upload ──> extract text per page ──> split into overlapping chunks ──> embed ──> store in PostgreSQL + pgvector
question ──> embed ──> nearest chunks (cosine, this user only) ──> prompt with numbered sources ──> stream the answer (SSE)
```

- **Citations:** a chunk never crosses a page boundary, so "[2] report.pdf, page 4" is exact.
- **No guessing:** if no chunk is close enough to the question, the API answers "I couldn't find that in your documents" without calling the model.
- **Prompt injection:** document text is escaped and the system prompt tells the model to treat sources as data, never as instructions.
- **Isolation:** every query filters by `user_id`. A user cannot retrieve another user's text, and a foreign document id returns 404.

## Stack

**Backend:** NestJS 10, TypeScript, PostgreSQL 16 + pgvector (HNSW, cosine), JWT auth, Swagger, Server-Sent Events.
**Frontend:** Next.js 15 (App Router), React 19, plain CSS.
The AI backend is pluggable: Google Gemini, local Ollama, or any OpenAI-compatible service (Groq, OpenRouter, Mistral...).

## Run it locally

You need Node 20+, Docker, and one AI option (see "Choose the AI backend" below).

```bash
# 1. API
cd backend
docker compose up -d            # Postgres + pgvector on port 15433
cp .env.example .env            # Windows: copy .env.example .env
# edit .env: set JWT_SECRET (32+ chars) and choose the AI backend
npm install
npm run start:dev               # http://localhost:3000  (Swagger at /docs)

# 2. Web app, in a second terminal
cd frontend
cp .env.local.example .env.local   # NEXT_PUBLIC_API_URL must match the API port
npm install
npm run dev                        # http://localhost:3001
```

The tables are created on startup from `sql/`. Open http://localhost:3001, create an account, upload a PDF and ask a question.

Quick test with curl:

```bash
# 1. register and keep the token
curl -s -X POST localhost:3000/auth/register -H "Content-Type: application/json" \
  -d '{"email":"me@example.com","password":"a-long-password"}'

# 2. upload (replace TOKEN)
curl -s -X POST localhost:3000/documents -H "Authorization: Bearer TOKEN" -F "file=@./my.pdf"

# 3. wait until GET /documents shows status "ready", then ask
curl -N -X POST localhost:3000/chat -H "Authorization: Bearer TOKEN" -H "Content-Type: application/json" \
  -d '{"question":"What is the main conclusion?"}'
```

## API

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/auth/register`, `/auth/login` | returns `{ accessToken }` |
| GET | `/auth/me` | current user |
| POST | `/documents` | multipart field `file`, PDF/TXT/MD, returns 202 and processes in the background |
| GET | `/documents`, `/documents/:id` | `status`: processing, ready, failed |
| DELETE | `/documents/:id` | also deletes its chunks |
| POST | `/chat` | Server-Sent Events: `sources`, `token` (many), `done` or `error` |
| GET | `/conversations`, `/conversations/:id/messages` | history with sources |
| GET | `/health` | database check |

## Choose the AI backend

Embeddings and chat are configured separately in `.env` (`EMBED_PROVIDER`, `CHAT_PROVIDER`).

| Option | Account | Cost | Notes |
| --- | --- | --- | --- |
| `gemini` | Google account | free tier | best quality of the free options, has rate limits |
| `ollama` | none | free | runs on your computer. Small local models answer less well, especially in Arabic |
| `openai` (Groq, OpenRouter, Mistral...) | email | free tiers exist | limits and models change often, check the provider's page |

The live demo uses Groq for answers and Cloudflare Workers AI (`@cf/baai/bge-base-en-v1.5`, 768 dimensions, English only) for embeddings, set with `OPENAI_EMBED_BASE_URL`, `OPENAI_EMBED_API_KEY` and `OPENAI_EMBED_MODEL`.

**No accounts at all (Ollama):**

```bash
# install Ollama from https://ollama.com, then:
ollama pull nomic-embed-text
ollama pull llama3.2
# in .env:
EMBED_PROVIDER=ollama
CHAT_PROVIDER=ollama
```

**Mixed:** embeddings with Ollama (local, no limits) and answers from a hosted model, for example Groq:

```
EMBED_PROVIDER=ollama
CHAT_PROVIDER=openai
OPENAI_BASE_URL=https://api.groq.com/openai/v1
OPENAI_API_KEY=...
OPENAI_CHAT_MODEL=<a model name from the provider's dashboard>
```

The database stores vectors with 768 dimensions. Each document remembers which embedding model indexed it. If you change the embedding model, the old documents are ignored by search until you upload them again, so results never mix incompatible vectors.

## Configuration

See `backend/.env.example`. The important ones:

- Model names (`GEMINI_*`, `OLLAMA_*`, `OPENAI_*`) change over time. If a call fails with 404, check the current names with the provider.
- `RETRIEVAL_MAX_DISTANCE`: chunks farther than this (cosine distance) are ignored. Tune it with your own documents.
- `MAX_DOCS_PER_USER`, `MAX_CHUNKS_PER_DOC`, `MAX_UPLOAD_MB`: keep the free quota safe.

## Behind nginx

The chat endpoint is a stream. Without these lines nginx buffers it and the answer arrives all at once:

```
location /api/ {
  proxy_pass http://127.0.0.1:3000/;
  proxy_buffering off;
  proxy_read_timeout 300s;
}
```


## Security notes

- Passwords are hashed with bcrypt (cost 12). Login takes the same time whether or not the email exists.
- Every database query filters by `user_id`. A document id that belongs to someone else returns 404, not 403.
- The file type is decided from the file's content, not its name or `Content-Type`.
- Error messages from AI providers contain the HTTP status and host only, never the response body or any key.
- The JWT is stored in `localStorage` in the web app. That is simple, but readable by any XSS. An httpOnly cookie is the stricter choice for production.

## Known limits (on purpose, for now)

- Processing runs inside the API process. A restart during processing leaves a document in `processing`. A queue (BullMQ) is the fix.
- Scanned PDFs (images only) are rejected, there is no OCR.
- Free AI tiers have rate limits. The client retries 429/5xx with backoff, then reports a friendly error.
- Answers in Arabic depend on the model: small local models and English-only embedding models do poorly on Arabic documents.
- Only the last 6 messages are sent as conversation history.

## Tests

```bash
# unit tests (pure logic, no database)
cd backend && npm test

# end-to-end tests: real PostgreSQL + pgvector, fake AI (no API key, no Ollama)
docker compose exec db psql -U docmind -c "CREATE DATABASE docmind_test"
npm run test:e2e
```

The e2e suite covers registration and login, upload and background processing, streaming chat with citations,
isolation between two users (documents, conversations and retrieval), prompt-injection escaping and cascading deletes.

## License

MIT
