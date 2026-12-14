export const EMBEDDING_DIMENSIONS = 768;

/** Scales a vector to length 1. Required for gemini-embedding-001 when it is truncated below 3072 dimensions. */
export function l2Normalize(values: number[]): number[] {
  let sum = 0;
  for (const v of values) sum += v * v;
  const norm = Math.sqrt(sum);
  if (norm === 0) return values.slice();
  return values.map((v) => v / norm);
}

/** pgvector text format: '[0.1,0.2,...]'. Throws on NaN/Infinity so bad data never reaches SQL. */
export function toVectorLiteral(values: number[]): string {
  if (values.some((v) => !Number.isFinite(v))) throw new Error('Vector contains a non-finite number');
  return `[${values.join(',')}]`;
}
