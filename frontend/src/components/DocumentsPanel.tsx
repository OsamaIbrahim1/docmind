'use client';

import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { useAuth } from '@/lib/auth';
import { ApiError } from '@/lib/errors';
import { formatBytes, validateFile } from '@/lib/format';
import type { DocumentItem } from '@/lib/types';

interface Props {
  docs: DocumentItem[];
  onChange(docs: DocumentItem[]): void;
  selectedId: string | null;
  onSelect(id: string | null): void;
}

export function DocumentsPanel({ docs, onChange, selectedId, onSelect }: Props) {
  const { api } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);

  const refresh = useCallback(async () => {
    try {
      onChange(await api.documents());
    } catch {
      /* the next poll retries */
    }
  }, [api, onChange]);

  // Poll while something is still being processed.
  const processing = docs.some((d) => d.status === 'processing');
  useEffect(() => {
    if (!processing) return;
    const t = setInterval(refresh, 2500);
    return () => clearInterval(t);
  }, [processing, refresh]);

  async function upload(file: File) {
    const problem = validateFile(file);
    if (problem) return setError(problem);
    setError(null);
    setUploading(true);
    try {
      await api.upload(file);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (input.current) input.current.value = '';
    }
  }

  async function remove(d: DocumentItem) {
    if (!window.confirm(`Delete "${d.filename}"? Its chunks are removed too.`)) return;
    try {
      await api.deleteDocument(d.id);
      if (selectedId === d.id) onSelect(null);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed.');
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) void upload(f);
  }

  return (
    <section aria-label="Documents">
      <h2>Library</h2>
      <div
        className={`drop${dragging ? ' over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          ref={input}
          id="file"
          type="file"
          accept=".pdf,.txt,.md"
          hidden
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
        />
        <button className="primary" disabled={uploading} onClick={() => input.current?.click()}>
          {uploading ? 'Uploading…' : 'Upload a file'}
        </button>
        <small className="muted">or drop it here · PDF, TXT, MD · up to 10 MB</small>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <ul className="list">
        {docs.length === 0 && <li className="muted">No documents yet.</li>}
        {docs.map((d) => (
          <li key={d.id} className={selectedId === d.id ? 'active' : ''}>
            <button
              className="row"
              disabled={d.status !== 'ready'}
              aria-pressed={selectedId === d.id}
              title={d.status === 'ready' ? 'Ask only this document' : undefined}
              onClick={() => onSelect(selectedId === d.id ? null : d.id)}
            >
              <span className="name" dir="auto">
                {d.filename}
              </span>
              <small className={d.status === 'failed' ? 'error' : 'muted'}>
                {d.status === 'processing' && 'Processing…'}
                {d.status === 'failed' && (d.error || 'Failed')}
                {d.status === 'ready' && `${d.page_count ?? '?'} pages · ${d.chunk_count ?? '?'} chunks · ${formatBytes(d.size_bytes)}`}
              </small>
            </button>
            <button className="icon" aria-label={`Delete ${d.filename}`} onClick={() => remove(d)}>
              ✕
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
