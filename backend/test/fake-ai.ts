import { ChatTurn, EmbedKind } from '../src/ai/ai.types';

const DIMS = 768;

/** Deterministic bag-of-words embedding: texts that share words end up close together. No network, no model. */
export function fakeVector(text: string): number[] {
  const v = new Array<number>(DIMS).fill(0);
  for (const word of text.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []) {
    let h = 2166136261;
    for (let i = 0; i < word.length; i++) h = Math.imul(h ^ word.charCodeAt(i), 16777619);
    v[Math.abs(h) % DIMS] += 1;
  }
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / norm);
}

export class FakeAiService {
  chatCalls: { system: string; turns: ChatTurn[] }[] = [];

  embeddingId() {
    return 'fake:bag-of-words:768';
  }

  async embed(texts: string[], _kind: EmbedKind) {
    return texts.map(fakeVector);
  }

  async *streamChat(system: string, turns: ChatTurn[]) {
    this.chatCalls.push({ system, turns });
    for (const t of ['The warranty ', 'lasts two years ', '[1].']) yield t;
  }
}
