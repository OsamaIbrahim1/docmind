export type Segment = { type: 'text'; value: string } | { type: 'cite'; numbers: number[]; raw: string };

/**
 * Splits an answer into plain text and citation markers like [1], [2][3] or [1, 2].
 * Rendering the markers as React elements (never as HTML) keeps the answer safe from injection.
 */
export function splitCitations(text: string): Segment[] {
  const re = /\[(\d{1,2}(?:\s*[,–-]\s*\d{1,2})*)\]/g;
  const out: Segment[] = [];
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ type: 'text', value: text.slice(last, m.index) });
    out.push({ type: 'cite', numbers: expand(m[1]), raw: m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ type: 'text', value: text.slice(last) });
  return out;
}

/** "1, 3" -> [1, 3]; "2-6" -> [2, 3, 4, 5, 6]. Ranges that run backwards or span more than 20 numbers are kept as their endpoints. */
function expand(spec: string): number[] {
  const out: number[] = [];
  const tokens = spec.split(/\s*([,\u2013-])\s*/);
  let prev: number | null = null;
  let op = ',';
  for (const t of tokens) {
    if (t === ',' || t === '-' || t === '\u2013') {
      op = t;
      continue;
    }
    const n = Number(t);
    if (op !== ',' && prev !== null && n > prev && n - prev <= 20) {
      for (let k = prev + 1; k <= n; k++) out.push(k);
    } else {
      out.push(n);
    }
    prev = n;
    op = ',';
  }
  return out;
}
