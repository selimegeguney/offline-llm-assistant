import * as Battery from 'expo-battery';
import * as Device from 'expo-device';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { db } from '../db/database';
import { generate, loadChatModel, unloadChatModel } from '../llm/engine';
import type { ModelSpec } from '../llm/models';
import { BENCH_PROMPTS, type BenchLang, type BenchPrompt } from './prompts';

// Runs the fixed prompt set against one model and stores every measurement
// in SQLite (table bench_results). Results are exported as CSV for analysis
// in Python (pandas/matplotlib) for the thesis.

export type BenchConfig = {
  model: ModelSpec;
  repetitions: number; // each prompt is run this many times
  maxTokens: number;
  langs: BenchLang[];
  coldLoad: boolean; // unload first so load time is measured from scratch
};

export type BenchProgress = { done: number; total: number; current?: { id: string; lang: BenchLang; rep: number } };

export const deviceLabel = () => `${Device.modelName ?? 'unknown'} / iOS ${Device.osVersion ?? '?'}`;

async function batteryLevel(): Promise<number | null> {
  try {
    const level = await Battery.getBatteryLevelAsync();
    return level >= 0 ? level : null; // simulator reports -1
  } catch {
    return null;
  }
}

export async function runBenchmark(
  cfg: BenchConfig,
  onProgress: (p: BenchProgress) => void,
  shouldStop: () => boolean,
): Promise<string> {
  const runId = `${cfg.model.id}-${Date.now()}`;
  const prompts: BenchPrompt[] = BENCH_PROMPTS.filter((p) => cfg.langs.includes(p.lang));
  const total = prompts.length * cfg.repetitions;

  if (cfg.coldLoad) await unloadChatModel();
  const load = await loadChatModel(cfg.model);

  // One warm-up run so GPU shader compilation does not distort the first measurement.
  await generate([{ role: 'user', content: 'Hi' }], { maxTokens: 8, temperature: 0 });

  let done = 0;
  for (let rep = 1; rep <= cfg.repetitions; rep++) {
    for (const p of prompts) {
      if (shouldStop()) return runId;
      onProgress({ done, total, current: { id: p.id, lang: p.lang, rep } });
      const r = await generate([{ role: 'user', content: p.text }], {
        maxTokens: cfg.maxTokens,
        temperature: 0, // deterministic output so quality can be compared across runs
      });
      db.runSync(
        `INSERT INTO bench_results (run_id, created_at, device, model_id, quant, load_ms, prompt_id, category, lang,
          repetition, ttft_ms, prompt_tokens, prompt_tps, gen_tokens, gen_tps, total_ms, battery_level, output)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        runId, Date.now(), deviceLabel(), cfg.model.id, cfg.model.quant, load.loadMs, p.id, p.category, p.lang,
        rep, r.stats.ttftMs, r.stats.promptTokens, r.stats.promptTps, r.stats.genTokens, r.stats.genTps,
        r.stats.totalMs, await batteryLevel(), r.text,
      );
      done++;
    }
  }
  onProgress({ done, total });
  return runId;
}

export type RunSummary = {
  run_id: string;
  model_id: string;
  quant: string;
  device: string;
  n: number;
  load_ms: number;
  avg_ttft: number;
  avg_prompt_tps: number;
  avg_gen_tps: number;
  started: number;
};

export const listRuns = () =>
  db.getAllSync<RunSummary>(`
    SELECT run_id, model_id, quant, device, COUNT(*) AS n, MAX(load_ms) AS load_ms,
           AVG(ttft_ms) AS avg_ttft, AVG(prompt_tps) AS avg_prompt_tps, AVG(gen_tps) AS avg_gen_tps,
           MIN(created_at) AS started
    FROM bench_results GROUP BY run_id ORDER BY started DESC`);

export const deleteRun = (runId: string) => db.runSync('DELETE FROM bench_results WHERE run_id = ?', runId);

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function exportCsv(dialogTitle: string) {
  const rows = db.getAllSync<Record<string, unknown>>('SELECT * FROM bench_results ORDER BY id');
  if (!rows.length) throw new Error('No results to export');
  const cols = Object.keys(rows[0]);
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n');
  const file = new File(Paths.cache, `benchmark-${Date.now()}.csv`);
  file.write(csv);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle });
}
