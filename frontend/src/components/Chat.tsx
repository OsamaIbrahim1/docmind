'use client';

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useAuth } from '@/lib/auth';
import { ApiError } from '@/lib/errors';
import type { ChatMessage, DocumentItem, StoredMessage } from '@/lib/types';
import { Message } from './Message';

interface Props {
  conversationId: string | null;
  scopeDoc: DocumentItem | null;
  hasDocs: boolean;
  onConversation(id: string): void;
}

const uid = () => Math.random().toString(36).slice(2);

function fromStored(list: StoredMessage[]): ChatMessage[] {
  return list.map((m) => ({ id: `s${m.id}`, role: m.role, content: m.content, sources: m.sources ?? undefined }));
}

export function Chat({ conversationId, scopeDoc, hasDocs, onConversation }: Props) {
  const { api } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const convRef = useRef<string | null>(conversationId);
  const bottom = useRef<HTMLDivElement>(null);

  // Load history when the sidebar selects another conversation. A conversation we just created is already on screen.
  useEffect(() => {
    if (conversationId === convRef.current && messages.length > 0) return;
    convRef.current = conversationId;
    abort.current?.abort();
    setBusy(false);
    setLoadError(null);
    if (!conversationId) return setMessages([]);
    let cancelled = false;
    api
      .messages(conversationId)
      .then((list) => !cancelled && setMessages(fromStored(list)))
      .catch((e) => !cancelled && setLoadError(e instanceof ApiError ? e.message : 'Could not load messages.'));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, api]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  useEffect(() => () => abort.current?.abort(), []);

  function patchLast(fn: (m: ChatMessage) => ChatMessage) {
    setMessages((prev) => prev.map((m, i) => (i === prev.length - 1 ? fn(m) : m)));
  }

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const q = question.trim();
    if (q.length < 2 || busy) return;
    setQuestion('');
    setBusy(true);
    setMessages((prev) => [
      ...prev,
      { id: uid(), role: 'user', content: q },
      { id: uid(), role: 'assistant', content: '', streaming: true },
    ]);

    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      await api.chat(
        { question: q, documentId: scopeDoc?.id, conversationId: convRef.current ?? undefined },
        {
          onSources: (id, sources) => {
            convRef.current = id;
            onConversation(id);
            patchLast((m) => ({ ...m, sources }));
          },
          onToken: (t) => patchLast((m) => ({ ...m, content: m.content + t })),
          onDone: () => patchLast((m) => ({ ...m, streaming: false })),
          onError: (message) => patchLast((m) => ({ ...m, streaming: false, error: message })),
        },
        ctrl.signal,
      );
      patchLast((m) => ({ ...m, streaming: false }));
    } catch (err) {
      patchLast((m) => ({ ...m, streaming: false, error: err instanceof ApiError ? err.message : 'Something went wrong.' }));
    } finally {
      setBusy(false);
    }
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  }

  return (
    <section className="chat" aria-label="Chat">
      <div className="scope muted">
        Reading <strong dir="auto">{scopeDoc ? scopeDoc.filename : 'all your documents'}</strong>
      </div>

      <div className="messages" aria-live="polite">
        {loadError && (
          <p className="error" role="alert">
            {loadError}
          </p>
        )}
        {messages.length === 0 && !loadError && (
          <div className="empty">
            <h2 className="empty-title">{hasDocs ? 'What do you want to know?' : 'Start with a document'}</h2>
            <p className="muted">
              {hasDocs
                ? 'Answers come with the pages they were found on.'
                : 'Upload a PDF, TXT or MD file on the left, then ask questions about it.'}
            </p>
            {hasDocs && (
              <div className="suggest">
                {['Summarize this document in five points', 'What are the key dates and numbers?', 'List the main topics it covers'].map((q) => (
                  <button key={q} type="button" onClick={() => setQuestion(q)}>
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {messages.map((m) => (
          <Message key={m.id} m={m} />
        ))}
        <div ref={bottom} />
      </div>

      <form className="composer" onSubmit={send}>
        <textarea
          dir="auto"
          rows={2}
          maxLength={1000}
          placeholder="Ask about your documents…"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={onKey}
          aria-label="Your question"
        />
        {busy ? (
          <button type="button" onClick={() => abort.current?.abort()}>
            Stop
          </button>
        ) : (
          <button className="primary" disabled={question.trim().length < 2 || !hasDocs}>
            Send
          </button>
        )}
      </form>
    </section>
  );
}
