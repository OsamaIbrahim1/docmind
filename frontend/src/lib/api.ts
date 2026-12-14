import { ApiError, friendlyStatus, messageFrom } from './errors';
import { SseEventParser } from './sse';
import type { Conversation, DocumentItem, Source, StoredMessage } from './types';

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000').replace(/\/+$/, '');

export interface ChatHandlers {
  onSources(conversationId: string, sources: Source[]): void;
  onToken(text: string): void;
  onDone(conversationId: string): void;
  onError(message: string): void;
}

async function readError(res: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* not JSON */
  }
  return new ApiError(messageFrom(body, friendlyStatus(res.status)), res.status);
}

/** An API client bound to one token. `onUnauthorized` runs when the server says the token is no longer valid. */
export function createApi(token: string | null, onUnauthorized: () => void) {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${API_URL}${path}`, {
        ...init,
        headers: {
          ...(init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...init.headers,
        },
      });
    } catch {
      throw new ApiError('Cannot reach the server. Is the API running?', 0);
    }
    if (res.status === 401 && token) onUnauthorized();
    if (!res.ok) throw await readError(res);
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  return {
    login: (email: string, password: string) =>
      request<{ accessToken: string }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
    register: (email: string, password: string) =>
      request<{ accessToken: string }>('/auth/register', { method: 'POST', body: JSON.stringify({ email, password }) }),

    documents: () => request<DocumentItem[]>('/documents'),
    upload: (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return request<DocumentItem>('/documents', { method: 'POST', body: form });
    },
    deleteDocument: (id: string) => request<void>(`/documents/${id}`, { method: 'DELETE' }),

    conversations: () => request<Conversation[]>('/conversations'),
    messages: (id: string) => request<StoredMessage[]>(`/conversations/${id}/messages`),
    deleteConversation: (id: string) => request<void>(`/conversations/${id}`, { method: 'DELETE' }),

    /** Streams the answer. Resolves when the stream ends. Throws ApiError for errors before the stream starts. */
    async chat(
      body: { question: string; documentId?: string; conversationId?: string },
      handlers: ChatHandlers,
      signal: AbortSignal,
    ): Promise<void> {
      let res: Response;
      try {
        res = await fetch(`${API_URL}/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify(body),
          signal,
        });
      } catch (err) {
        if (signal.aborted) return;
        throw new ApiError('Cannot reach the server. Is the API running?', 0);
      }
      if (res.status === 401) onUnauthorized();
      if (!res.ok) throw await readError(res);
      if (!res.body) throw new ApiError('The server sent an empty response.', 0);

      const parser = new SseEventParser();
      const decoder = new TextDecoder();
      const reader = res.body.getReader();

      const dispatch = (event: string, data: string) => {
        let json: any;
        try {
          json = JSON.parse(data);
        } catch {
          return;
        }
        if (event === 'sources') handlers.onSources(json.conversationId, json.sources ?? []);
        else if (event === 'token') handlers.onToken(String(json.text ?? ''));
        else if (event === 'done') handlers.onDone(json.conversationId);
        else if (event === 'error') handlers.onError(String(json.message ?? 'Something went wrong.'));
      };

      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          for (const ev of parser.feed(decoder.decode(value, { stream: true }))) dispatch(ev.event, ev.data);
        }
        for (const ev of parser.flush()) dispatch(ev.event, ev.data);
      } catch (err) {
        if (!signal.aborted) throw new ApiError('The connection was interrupted.', 0);
      }
    },
  };
}

export type Api = ReturnType<typeof createApi>;
