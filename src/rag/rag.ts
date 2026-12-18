import { db, getNote, listNotes } from '../db/database';
import { currentEmbeddingModel, embed } from '../llm/engine';
import { getModel } from '../llm/models';

// Retrieval-Augmented Generation over the user's notes.
// Two retrieval strategies, so the thesis can compare them:
//   - 'embedding': cosine similarity on vectors from the on-device embedding model
//   - 'keyword'  : BM25 lexical scoring (no extra model needed; used as fallback/baseline)

export type Retrieved = { noteId: number; title: string; text: string; score: number };
export type RetrievalMode = 'embedding' | 'keyword';

const CHUNK_CHARS = 600;
const CHUNK_OVERLAP = 100;
const MIN_BM25 = 1.0; // empirically: single incidental word matches score below this

export function chunkText(text: string): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= CHUNK_CHARS) return clean ? [clean] : [];
  const chunks: string[] = [];
  for (let start = 0; start < clean.length; start += CHUNK_CHARS - CHUNK_OVERLAP) {
    chunks.push(clean.slice(start, start + CHUNK_CHARS));
    if (start + CHUNK_CHARS >= clean.length) break;
  }
  return chunks;
}

// Bump when the way chunks are embedded changes (e.g. task prefixes), so old
// vectors count as missing and are re-embedded instead of being mixed in.
const INDEX_VERSION = 2;

/** Value stored in note_chunks.embed_model for vectors made the current way. */
export const embedTag = () => {
  const model = currentEmbeddingModel();
  return model ? `${model}@v${INDEX_VERSION}` : null;
};

const embedAs = (text: string, kind: 'query' | 'doc') => {
  const spec = getModel(currentEmbeddingModel() ?? '');
  const prefix = (kind === 'query' ? spec?.queryPrefix : spec?.docPrefix) ?? '';
  return embed(prefix + text);
};

/** Re-chunks one note and embeds the chunks if an embedding model is loaded. */
export async function indexNote(noteId: number) {
  const note = getNote(noteId);
  if (!note) return;
  const model = embedTag();
  const chunks: { text: string; vec: number[] | null }[] = [];
  for (const text of chunkText(`${note.title}. ${note.body}`)) {
    chunks.push({ text, vec: model ? await embedAs(text, 'doc') : null });
  }
  // Replace the old chunks in one step after all awaits, so two overlapping
  // indexNote calls for the same note cannot leave duplicate chunks.
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM note_chunks WHERE note_id = ?', noteId);
    for (const { text, vec } of chunks) {
      db.runSync(
        'INSERT INTO note_chunks (note_id, text, embedding, embed_model) VALUES (?, ?, ?, ?)',
        noteId,
        text,
        vec ? JSON.stringify(vec) : null,
        vec ? model : null,
      );
    }
  });
}

/** Embeds only the chunks that have no vector from the current embedding model. */
export async function embedMissingChunks() {
  const model = embedTag();
  if (!model) return 0;
  const rows = db.getAllSync<{ id: number; text: string }>(
    'SELECT id, text FROM note_chunks WHERE embed_model IS NULL OR embed_model != ?',
    model,
  );
  for (const r of rows) {
    const vec = await embedAs(r.text, 'doc');
    if (vec) db.runSync('UPDATE note_chunks SET embedding = ?, embed_model = ? WHERE id = ?', JSON.stringify(vec), model, r.id);
  }
  return rows.length;
}

/** Embeds every chunk that is missing a vector for the current embedding model. */
export async function reindexAll(onProgress?: (done: number, total: number) => void) {
  const notes = listNotes();
  for (let i = 0; i < notes.length; i++) {
    await indexNote(notes[i].id);
    onProgress?.(i + 1, notes.length);
  }
}

type ChunkRow = { note_id: number; title: string; text: string; embedding: string | null; embed_model: string | null };

const allChunks = () =>
  db.getAllSync<ChunkRow>(
    'SELECT c.note_id, n.title, c.text, c.embedding, c.embed_model FROM note_chunks c JOIN notes n ON n.id = c.note_id',
  );

function cosine(a: number[], b: number[]) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

const tokenize = (s: string) =>
  s.toLocaleLowerCase('tr-TR').normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 1);

// Prefix match so Turkish suffixes still hit ("toplantı" ~ "toplantıda"),
// but only for real words: numbers and short stems must match exactly.
function termMatches(q: string, t: string) {
  if (q === t) return true;
  const [short, long] = q.length <= t.length ? [q, t] : [t, q];
  return short.length >= 4 && !/^\d+$/.test(short) && long.startsWith(short);
}

function bm25(query: string, docs: string[], k1 = 1.5, b = 0.75): number[] {
  const q = tokenize(query);
  const toks = docs.map(tokenize);
  const avgLen = toks.reduce((s, d) => s + d.length, 0) / (toks.length || 1);
  // Document frequency uses the same (prefix) matching as tf, so a term that only
  // appears with a suffix ("toplantıda") is not treated as the rarest word.
  const vocab = toks.map((d) => [...new Set(d)]);
  const df = new Map(q.map((term) => [term, vocab.filter((v) => v.some((t) => termMatches(term, t))).length]));
  return toks.map((d) => {
    let score = 0;
    for (const term of q) {
      const tf = d.filter((t) => termMatches(term, t)).length;
      if (!tf) continue;
      const n = df.get(term)!;
      const idf = Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
      score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * d.length) / avgLen)));
    }
    return score;
  });
}

export async function retrieve(query: string, k = 3): Promise<{ mode: RetrievalMode; hits: Retrieved[] }> {
  const rows = allChunks();
  if (!rows.length) return { mode: 'keyword', hits: [] };
  const model = embedTag();
  const embedded = rows.filter((r) => r.embedding && r.embed_model === model);

  if (model && embedded.length === rows.length) {
    const qv = await embedAs(query, 'query');
    if (qv) {
      const hits = embedded
        .map((r) => ({ noteId: r.note_id, title: r.title, text: r.text, score: cosine(qv, JSON.parse(r.embedding!)) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, k)
        .filter((h) => h.score > 0.3);
      return { mode: 'embedding', hits };
    }
  }

  const scores = bm25(query, rows.map((r) => r.text));
  const top = Math.max(...scores);
  // Keep only clearly relevant chunks: weak lexical matches confuse small models.
  const hits = rows
    .map((r, i) => ({ noteId: r.note_id, title: r.title, text: r.text, score: scores[i] }))
    .filter((h) => h.score >= MIN_BM25 && h.score >= top * 0.6)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
  return { mode: 'keyword', hits };
}
