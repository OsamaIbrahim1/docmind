'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import type { Conversation, DocumentItem } from '@/lib/types';
import { Chat } from './Chat';
import { DocumentsPanel } from './DocumentsPanel';

export function Workspace() {
  const { api, signOut } = useAuth();
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<string | null>(null);
  const [convId, setConvId] = useState<string | null>(null);
  // Changing this remounts <Chat> so "New chat" always starts clean.
  const [chatKey, setChatKey] = useState(0);

  const loadConvs = useCallback(() => api.conversations().then(setConvs).catch(() => {}), [api]);

  useEffect(() => {
    api.documents().then(setDocs).catch(() => {});
    void loadConvs();
  }, [api, loadConvs]);

  async function removeConv(id: string) {
    if (!window.confirm('Delete this conversation?')) return;
    try {
      await api.deleteConversation(id);
      if (convId === id) newChat();
      await loadConvs();
    } catch {
      /* leave the list as is */
    }
  }

  function newChat() {
    setConvId(null);
    setChatKey((k) => k + 1);
  }

  const scopeDoc = docs.find((d) => d.id === selectedDoc && d.status === 'ready') ?? null;

  return (
    <div className="shell">
      <aside className="side">
        <header className="top">
          <strong>DocMind</strong>
          <button className="link" onClick={signOut}>
            Sign out
          </button>
        </header>

        <DocumentsPanel docs={docs} onChange={setDocs} selectedId={selectedDoc} onSelect={setSelectedDoc} />

        <section aria-label="Conversations">
          <h2>
            Conversations <button className="link" onClick={newChat}>+ New</button>
          </h2>
          <ul className="list">
            {convs.length === 0 && <li className="muted">None yet.</li>}
            {convs.map((c) => (
              <li key={c.id} className={convId === c.id ? 'active' : ''}>
                <button className="row" onClick={() => setConvId(c.id)}>
                  <span className="name" dir="auto">
                    {c.title}
                  </span>
                </button>
                <button className="icon" aria-label={`Delete conversation ${c.title}`} onClick={() => removeConv(c.id)}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </section>
      </aside>

      <main className="main">
        <Chat
          key={chatKey}
          conversationId={convId}
          scopeDoc={scopeDoc}
          hasDocs={docs.some((d) => d.status === 'ready')}
          onConversation={(id) => {
            setConvId(id);
            void loadConvs();
          }}
        />
      </main>
    </div>
  );
}
