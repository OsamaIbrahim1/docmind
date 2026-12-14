export type Segment = { type: 'text'; value: string } | { type: 'cite'; numbers: number[]; raw: string };

/**
 * Splits an answer into plain text and citation markers like [1], [2][3] or [1, 2].
 * Rendering the markers as React elements (never as HTML) keeps the answer safe from injection.
 */
export function splitCitations(text: string): Segment[] {
  const re = /\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\]/g;
  const out: Segment[] = [];
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ type: 'text', value: text.slice(last, m.index) });
    out.push({ type: 'cite', numbers: m[1].split(',').map((n) => Number(n.trim())), raw: m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ type: 'text', value: text.slice(last) });
  return out;
}
