export interface DocumentItem {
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

export interface Source {
  n: number;
  documentId: string;
  filename: string;
  page: number;
  chunkIndex: number;
  snippet: string;
  distance: number;
}

export interface Conversation {
  id: string;
  document_id: string | null;
  title: string;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: Source[];
  streaming?: boolean;
  error?: string;
}

export interface StoredMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  sources: Source[] | null;
  created_at: string;
}
