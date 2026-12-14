export type FileKind = 'pdf' | 'text';

/**
 * Decides the file type from the CONTENT, not from the name or the Content-Type header,
 * because both are controlled by the person uploading.
 */
export function detectFileKind(buffer: Buffer, filename: string): FileKind | null {
  if (buffer.length === 0) return null;
  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';

  const ext = filename.toLowerCase().split('.').pop();
  if (ext === 'txt' || ext === 'md') {
    // Binary files contain NUL bytes; real text does not.
    if (buffer.subarray(0, 8000).includes(0)) return null;
    return 'text';
  }
  return null;
}

export function safeFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'document';
  // Remove control characters and cap the length. The name is only displayed, never used as a path.
  return base.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 150) || 'document';
}
