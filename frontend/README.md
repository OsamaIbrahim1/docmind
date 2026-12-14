# DocMind frontend

Next.js 15 (App Router) + React 19, plain CSS.

## Run

```bash
cp .env.local.example .env.local   # Windows: copy .env.local.example .env.local
npm install
npm run dev                        # http://localhost:3001
```

`NEXT_PUBLIC_API_URL` must match the backend `PORT` (e.g. `http://localhost:3100`).
The backend's `CORS_ORIGIN` must be the frontend origin (default `http://localhost:3001`).

## Notes

- Streaming uses `fetch` + `ReadableStream` (not `EventSource`, which cannot send POST bodies or an Authorization header).
- Answers are rendered as React elements; citation markers like `[1]` become superscripts. No `dangerouslySetInnerHTML`.
- The JWT is kept in `localStorage`. Simple, but readable by any XSS; an httpOnly cookie is the stricter option for production.
- `npm test` covers the pure logic (SSE parser, citation splitter, error mapping, file validation).
