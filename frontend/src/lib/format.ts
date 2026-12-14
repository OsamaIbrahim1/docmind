export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export const MAX_UPLOAD_MB = 10; // keep in sync with MAX_UPLOAD_MB on the server (the server is the real check)
export const ALLOWED_EXTENSIONS = ['pdf', 'txt', 'md'];

/** Quick check before uploading so the person gets an instant message. Returns an error text or null. */
export function validateFile(file: { name: string; size: number }): string | null {
  const ext = file.name.toLowerCase().split('.').pop() ?? '';
  if (!ALLOWED_EXTENSIONS.includes(ext)) return 'Only PDF, TXT and MD files are supported.';
  if (file.size === 0) return 'This file is empty.';
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return `The file is larger than ${MAX_UPLOAD_MB} MB.`;
  return null;
}
