import { Directory, File, Paths } from 'expo-file-system';
import { initLlama, type LlamaContext } from 'llama.rn';
import { STOP_WORDS, type ModelSpec } from './models';

// Single place that owns the native llama.cpp contexts. Only one chat model
// and one embedding model are kept in memory at a time (phone RAM is limited).

export type GenStats = {
  ttftMs: number; // time to first token, wall clock
  promptTokens: number;
  promptTps: number; // prefill speed, tokens/s
  genTokens: number;
  genTps: number; // decode speed, tokens/s
  totalMs: number;
};

export type LoadInfo = { modelId: string; loadMs: number; gpu: boolean };

export type ToolCall = { name: string; arguments: string; id?: string };

export type GenResult = { text: string; toolCalls: ToolCall[]; stats: GenStats };

export type LlmMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: { type: 'function'; id?: string; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
};

const modelsDir = () => new Directory(Paths.document, 'models');
const modelFile = (spec: ModelSpec) => new File(modelsDir(), spec.fileName);
// llama.cpp expects a plain filesystem path, not a file:// URI.
const toPath = (uri: string) => decodeURI(uri.replace(/^file:\/\//, ''));

export const isDownloaded = (spec: ModelSpec) => modelFile(spec).exists;

export async function downloadModel(spec: ModelSpec, onProgress: (fraction: number) => void) {
  const dir = modelsDir();
  if (!dir.exists) dir.create({ intermediates: true });
  const tmp = new File(dir, `${spec.fileName}.part`);
  if (tmp.exists) tmp.delete();
  const task = File.createDownloadTask(spec.url, tmp, {
    onProgress: ({ bytesWritten, totalBytes }) =>
      onProgress(bytesWritten / (totalBytes > 0 ? totalBytes : spec.sizeBytes)),
  });
  await task.downloadAsync();
  // Rename only after a complete download so a partial file is never loaded.
  tmp.move(modelFile(spec));
}

export function deleteModel(spec: ModelSpec) {
  const f = modelFile(spec);
  if (f.exists) f.delete();
}

let chatCtx: LlamaContext | null = null;
let embedCtx: LlamaContext | null = null;
let embedModelId: string | null = null;

// --- Observable engine state -------------------------------------------------
// The provider and the benchmark both drive the same native context, so the
// engine (not React state) is the source of truth for what is loaded.
export type EngineState = {
  chat: LoadInfo | null;
  loading: boolean;
  /** Set while a task (e.g. the benchmark) owns the model; chat must wait. */
  exclusive: string | null;
};

let state: EngineState = { chat: null, loading: false, exclusive: null };
const listeners = new Set<() => void>();
const setState = (patch: Partial<EngineState>) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
};
export const getEngineState = () => state;
export const subscribeEngine = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export const setExclusive = (owner: string | null) => setState({ exclusive: owner });

// --- Mutex ---------------------------------------------------------------------
// llama.cpp contexts cannot run two completions at once, and releasing a context
// mid-completion can crash. Every load, unload and completion on the chat
// context runs through this queue, one at a time.
let queue: Promise<unknown> = Promise.resolve();
function serialized<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

export const currentChatModel = () => state.chat;
export const currentEmbeddingModel = () => embedModelId;

async function releaseChat() {
  const ctx = chatCtx;
  chatCtx = null;
  setState({ chat: null });
  await ctx?.release();
}

export function loadChatModel(spec: ModelSpec): Promise<LoadInfo> {
  return serialized(async () => {
    if (state.chat?.modelId === spec.id && chatCtx) return state.chat;
    await releaseChat();
    setState({ loading: true });
    try {
      const t0 = Date.now();
      const ctx = await initLlama({
        model: toPath(modelFile(spec).uri),
        n_ctx: 4096,
        n_gpu_layers: 99, // offload every layer to the Metal GPU
        use_mlock: true,
      });
      chatCtx = ctx;
      const info = { modelId: spec.id, loadMs: Date.now() - t0, gpu: ctx.gpu };
      setState({ chat: info });
      return info;
    } finally {
      setState({ loading: false });
    }
  });
}

export function unloadChatModel() {
  return serialized(releaseChat);
}

export async function loadEmbeddingModel(spec: ModelSpec) {
  if (embedModelId === spec.id && embedCtx) return;
  const old = embedCtx;
  embedCtx = null;
  embedModelId = null;
  await old?.release();
  embedCtx = await initLlama({
    model: toPath(modelFile(spec).uri),
    embedding: true,
    n_ctx: 2048,
    n_gpu_layers: 99,
  });
  embedModelId = spec.id;
}

export async function embed(text: string): Promise<number[] | null> {
  if (!embedCtx) return null;
  const { embedding } = await embedCtx.embedding(text);
  return embedding;
}

export type GenOptions = {
  tools?: object[];
  maxTokens?: number;
  temperature?: number;
  onToken?: (token: string) => void;
};

export function generate(messages: LlmMessage[], opts: GenOptions = {}): Promise<GenResult> {
  return serialized(() => runCompletion(messages, opts));
}

async function runCompletion(messages: LlmMessage[], opts: GenOptions): Promise<GenResult> {
  const ctx = chatCtx;
  if (!ctx) throw new Error('Chat model is not loaded');
  const t0 = Date.now();
  let ttftMs = -1;
  const result = await ctx.completion(
    {
      messages,
      n_predict: opts.maxTokens ?? 512,
      temperature: opts.temperature ?? 0.7,
      stop: STOP_WORDS,
      jinja: true,
      ...(opts.tools ? { tools: opts.tools, tool_choice: 'auto' } : {}),
    },
    (data) => {
      if (ttftMs < 0) ttftMs = Date.now() - t0;
      if (data.token) opts.onToken?.(data.token);
    },
  );
  const t = result.timings;
  return {
    text: (result.content ?? result.text ?? '').trim(),
    toolCalls: (result.tool_calls ?? []).map((c) => ({
      name: c.function.name,
      arguments: c.function.arguments,
      id: c.id,
    })),
    stats: {
      ttftMs,
      promptTokens: t.prompt_n,
      promptTps: t.prompt_per_second,
      genTokens: t.predicted_n,
      genTps: t.predicted_per_second,
      totalMs: Date.now() - t0,
    },
  };
}

export const stopGeneration = () => chatCtx?.stopCompletion();
