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

/**
 * Multer reads multipart file names as latin1, so a UTF-8 name like "سيرة.pdf" arrives as mojibake.
 * Re-decode it as UTF-8. Names that are already proper Unicode, or that are not valid UTF-8 when re-decoded, are left alone.
 */
export function fixMultipartFilename(name: string): string {
  if (/[^\u0000-\u00ff]/.test(name)) return name; // already contains real Unicode characters
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('\ufffd') ? name : decoded;
}
