import { openDatabaseSync } from 'expo-sqlite';

// All app data lives in one local SQLite file; nothing leaves the device.
export const db = openDatabaseSync('assistant.db');

db.execSync(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS note_chunks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    embedding TEXT,           -- JSON float array, NULL until embedded
    embed_model TEXT
  );
  CREATE TABLE IF NOT EXISTS bench_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    device TEXT NOT NULL,
    model_id TEXT NOT NULL,
    quant TEXT NOT NULL,
    load_ms INTEGER NOT NULL,
    prompt_id TEXT NOT NULL,
    category TEXT NOT NULL,
    lang TEXT NOT NULL,
    repetition INTEGER NOT NULL,
    ttft_ms INTEGER NOT NULL,
    prompt_tokens INTEGER NOT NULL,
    prompt_tps REAL NOT NULL,
    gen_tokens INTEGER NOT NULL,
    gen_tps REAL NOT NULL,
    total_ms INTEGER NOT NULL,
    battery_level REAL,
    output TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

export const getSetting = (key: string) =>
  db.getFirstSync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key)?.value ?? null;

export const setSetting = (key: string, value: string) =>
  db.runSync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);

// Migration: demo notes carry a sample_key ("sample:0" …) so they can be
// re-written when the app language changes. User notes keep it NULL.
if (!db.getAllSync<{ name: string }>('PRAGMA table_info(notes)').some((c) => c.name === 'sample_key')) {
  db.execSync('ALTER TABLE notes ADD COLUMN sample_key TEXT');
}

export type Note = {
  id: number;
  title: string;
  body: string;
  created_at: number;
  updated_at: number;
  sample_key: string | null;
};

export const listNotes = () => db.getAllSync<Note>('SELECT * FROM notes ORDER BY updated_at DESC');

export const getNote = (id: number) => db.getFirstSync<Note>('SELECT * FROM notes WHERE id = ?', id);

export function saveNote(note: { id?: number; title: string; body: string; sampleKey?: string }): number {
  const now = Date.now();
  if (note.id) {
    const old = getNote(note.id);
    if (old && old.title === note.title && old.body === note.body) return note.id; // nothing changed
    // Once the user edits a demo note it becomes theirs and is no longer auto-translated.
    db.runSync('UPDATE notes SET title = ?, body = ?, updated_at = ?, sample_key = NULL WHERE id = ?', note.title, note.body, now, note.id);
    return note.id;
  }
  return db.runSync(
    'INSERT INTO notes (title, body, created_at, updated_at, sample_key) VALUES (?, ?, ?, ?, ?)',
    note.title,
    note.body,
    now,
    now,
    note.sampleKey ?? null,
  ).lastInsertRowId;
}

/** Rewrites a demo note in place (keeps its id, dates and order). */
export function updateSampleNote(id: number, title: string, body: string) {
  db.runSync('UPDATE notes SET title = ?, body = ? WHERE id = ?', title, body, id);
}

export const listSampleNotes = () => db.getAllSync<Note>('SELECT * FROM notes WHERE sample_key IS NOT NULL');

export function markSampleNote(id: number, key: string) {
  db.runSync('UPDATE notes SET sample_key = ? WHERE id = ?', key, id);
}

export function deleteNote(id: number) {
  db.runSync('DELETE FROM note_chunks WHERE note_id = ?', id);
  db.runSync('DELETE FROM notes WHERE id = ?', id);
}
