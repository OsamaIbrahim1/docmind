import { splitCitations } from '@/lib/citations';
import type { ChatMessage } from '@/lib/types';

/** **bold** from the model becomes <strong>. Everything else stays plain text (React escapes it). */
function withBold(text: string) {
  return text.split(/(\*\*[^*\n]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
  );
}

export function Message({ m }: { m: ChatMessage }) {
  const sources = m.sources ?? [];
  return (
    <article className={`msg ${m.role}`}>
      <div className="bubble" dir="auto">
        {m.role === 'assistant'
          ? splitCitations(m.content).map((s, i) =>
              s.type === 'text' ? (
                <span key={i}>{withBold(s.value)}</span>
              ) : (
                <sup key={i} className="cite" title={s.numbers.map((n) => sources.find((x) => x.n === n)?.filename ?? '').join(', ')}>
                  {s.numbers.join(', ')}
                </sup>
              ),
            )
          : m.content}
        {m.streaming && <span className="caret" aria-hidden="true" />}
        {m.error && (
          <p className="error" role="alert">
            {m.error}
          </p>
        )}
      </div>

      {m.role === 'assistant' && sources.length > 0 && !m.streaming && (
        <details className="sources">
          <summary>
            {sources.length} source{sources.length > 1 ? 's' : ''} used
          </summary>
          <ol>
            {sources.map((s) => (
              <li key={s.n} value={s.n} className="excerpt">
                <span className="tab">p. {s.page}</span>
                <strong dir="auto">
                  <sup className="cite">{s.n}</sup> {s.filename}
                </strong>
                <blockquote dir="auto">{s.snippet}</blockquote>
              </li>
            ))}
          </ol>
        </details>
      )}
    </article>
  );
}
