// Catalog of GGUF models the app can download, run and benchmark.
// Sizes are the exact byte sizes reported by Hugging Face.
export type ModelKind = 'chat' | 'embedding';

export type ModelSpec = {
  id: string;
  kind: ModelKind;
  family: string;
  name: string;
  params: string;
  quant: string;
  fileName: string;
  url: string;
  sizeBytes: number;
  /** Embedding models trained with task prompts: prepended to queries / documents. */
  queryPrefix?: string;
  docPrefix?: string;
};

const hf = (repo: string, file: string) => `https://huggingface.co/${repo}/resolve/main/${file}`;

function chat(
  id: string,
  family: string,
  name: string,
  params: string,
  quant: string,
  repo: string,
  fileName: string,
  sizeBytes: number,
): ModelSpec {
  return { id, kind: 'chat', family, name, params, quant, fileName, url: hf(repo, fileName), sizeBytes };
}

export const CHAT_MODELS: ModelSpec[] = [
  chat('qwen2.5-0.5b-q4', 'Qwen', 'Qwen2.5 0.5B', '0.5B', 'Q4_K_M', 'Qwen/Qwen2.5-0.5B-Instruct-GGUF', 'qwen2.5-0.5b-instruct-q4_k_m.gguf', 491_400_032),
  chat('qwen2.5-0.5b-q8', 'Qwen', 'Qwen2.5 0.5B', '0.5B', 'Q8_0', 'Qwen/Qwen2.5-0.5B-Instruct-GGUF', 'qwen2.5-0.5b-instruct-q8_0.gguf', 675_710_816),
  chat('qwen2.5-1.5b-q4', 'Qwen', 'Qwen2.5 1.5B', '1.5B', 'Q4_K_M', 'Qwen/Qwen2.5-1.5B-Instruct-GGUF', 'qwen2.5-1.5b-instruct-q4_k_m.gguf', 1_117_320_736),
  chat('qwen2.5-1.5b-q8', 'Qwen', 'Qwen2.5 1.5B', '1.5B', 'Q8_0', 'Qwen/Qwen2.5-1.5B-Instruct-GGUF', 'qwen2.5-1.5b-instruct-q8_0.gguf', 1_894_532_128),
  chat('qwen2.5-3b-q4', 'Qwen', 'Qwen2.5 3B', '3B', 'Q4_K_M', 'Qwen/Qwen2.5-3B-Instruct-GGUF', 'qwen2.5-3b-instruct-q4_k_m.gguf', 2_104_932_768),
  chat('llama3.2-1b-q4', 'Llama', 'Llama 3.2 1B', '1B', 'Q4_K_M', 'bartowski/Llama-3.2-1B-Instruct-GGUF', 'Llama-3.2-1B-Instruct-Q4_K_M.gguf', 807_694_464),
  chat('llama3.2-1b-q5', 'Llama', 'Llama 3.2 1B', '1B', 'Q5_K_M', 'bartowski/Llama-3.2-1B-Instruct-GGUF', 'Llama-3.2-1B-Instruct-Q5_K_M.gguf', 911_503_488),
  chat('llama3.2-1b-q8', 'Llama', 'Llama 3.2 1B', '1B', 'Q8_0', 'bartowski/Llama-3.2-1B-Instruct-GGUF', 'Llama-3.2-1B-Instruct-Q8_0.gguf', 1_321_083_008),
  chat('llama3.2-3b-q4', 'Llama', 'Llama 3.2 3B', '3B', 'Q4_K_M', 'bartowski/Llama-3.2-3B-Instruct-GGUF', 'Llama-3.2-3B-Instruct-Q4_K_M.gguf', 2_019_377_696),
  chat('llama3.2-3b-q8', 'Llama', 'Llama 3.2 3B', '3B', 'Q8_0', 'bartowski/Llama-3.2-3B-Instruct-GGUF', 'Llama-3.2-3B-Instruct-Q8_0.gguf', 3_421_899_296),
  chat('gemma3-1b-q4', 'Gemma', 'Gemma 3 1B', '1B', 'Q4_K_M', 'ggml-org/gemma-3-1b-it-GGUF', 'gemma-3-1b-it-Q4_K_M.gguf', 806_058_240),
  chat('gemma3-1b-q8', 'Gemma', 'Gemma 3 1B', '1B', 'Q8_0', 'ggml-org/gemma-3-1b-it-GGUF', 'gemma-3-1b-it-Q8_0.gguf', 1_069_306_368),
  chat('gemma3-4b-q4', 'Gemma', 'Gemma 3 4B', '4B', 'Q4_K_M', 'ggml-org/gemma-3-4b-it-GGUF', 'gemma-3-4b-it-Q4_K_M.gguf', 2_489_757_856),
  chat('phi4-mini-q4', 'Phi', 'Phi-4-mini', '3.8B', 'Q4_K_M', 'bartowski/microsoft_Phi-4-mini-instruct-GGUF', 'microsoft_Phi-4-mini-instruct-Q4_K_M.gguf', 2_491_874_688),
];

export const EMBEDDING_MODELS: ModelSpec[] = [
  {
    id: 'embeddinggemma-300m-q8',
    kind: 'embedding',
    family: 'Gemma',
    name: 'EmbeddingGemma 300M',
    params: '300M',
    quant: 'Q8_0',
    fileName: 'embeddinggemma-300M-Q8_0.gguf',
    url: hf('ggml-org/embeddinggemma-300M-GGUF', 'embeddinggemma-300M-Q8_0.gguf'),
    sizeBytes: 333_590_944,
    // Prompt format from the EmbeddingGemma model card (retrieval task).
    queryPrefix: 'task: search result | query: ',
    docPrefix: 'title: none | text: ',
  },
];

export const ALL_MODELS = [...CHAT_MODELS, ...EMBEDDING_MODELS];
export const DEFAULT_CHAT_MODEL_ID = 'qwen2.5-0.5b-q4';

export const getModel = (id: string) => ALL_MODELS.find((m) => m.id === id);

export const formatSize = (bytes: number) =>
  bytes >= 1e9 ? `${(bytes / 1e9).toFixed(2)} GB` : `${Math.round(bytes / 1e6)} MB`;

export const STOP_WORDS = [
  '</s>',
  '<|end|>',
  '<|eot_id|>',
  '<|end_of_text|>',
  '<|im_end|>',
  '<|endoftext|>',
  '<end_of_turn>',
];
