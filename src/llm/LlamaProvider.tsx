import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { embedMissingChunks } from '../rag/rag';
import { DEFAULT_CHAT_MODEL_ID, EMBEDDING_MODELS, getModel } from './models';
import {
  currentEmbeddingModel,
  getEngineState,
  isDownloaded,
  loadChatModel,
  loadEmbeddingModel,
  subscribeEngine,
  type LoadInfo,
} from './engine';

// App-wide view of which model is active, shared by all tabs. What is actually
// loaded comes from the engine, so code that loads models directly (the
// benchmark) can never leave this out of sync.

type State = {
  chat: LoadInfo | null;
  chatModelId: string;
  loading: boolean;
  /** Who holds the model exclusively (e.g. 'benchmark'), or null. */
  exclusive: string | null;
  error: string | null;
  embeddingModelId: string | null;
  selectChatModel: (id: string) => Promise<void>;
  enableEmbedding: () => Promise<void>;
};

const Ctx = createContext<State | null>(null);

export function LlamaProvider({ children }: { children: ReactNode }) {
  const engine = useSyncExternalStore(subscribeEngine, getEngineState);
  const [wantedModelId, setWantedModelId] = useState(DEFAULT_CHAT_MODEL_ID);
  const [error, setError] = useState<string | null>(null);
  const [embeddingModelId, setEmbeddingModelId] = useState<string | null>(null);

  const selectChatModel = useCallback(async (id: string) => {
    const spec = getModel(id);
    setWantedModelId(id);
    setError(null);
    if (!spec || !isDownloaded(spec)) return;
    try {
      await loadChatModel(spec);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  const enableEmbedding = useCallback(async () => {
    const spec = EMBEDDING_MODELS[0];
    if (!isDownloaded(spec)) return;
    await loadEmbeddingModel(spec);
    setEmbeddingModelId(currentEmbeddingModel());
    // Notes saved before the embedding model was available have no vectors;
    // fill them in so retrieval does not silently stay on keyword search.
    await embedMissingChunks();
  }, []);

  // Load the default models once at startup (async: state updates happen after native init).
  useEffect(() => {
    const t = setTimeout(() => {
      selectChatModel(DEFAULT_CHAT_MODEL_ID);
      enableEmbedding().catch(() => {});
    }, 0);
    return () => clearTimeout(t);
  }, [selectChatModel, enableEmbedding]);

  // A loaded model wins over the wanted one: if the benchmark left a different
  // model in memory, the UI names that one.
  const chatModelId = engine.chat?.modelId ?? wantedModelId;

  return (
    <Ctx.Provider
      value={{
        chat: engine.chat,
        chatModelId,
        loading: engine.loading,
        exclusive: engine.exclusive,
        error,
        embeddingModelId,
        selectChatModel,
        enableEmbedding,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useLlama() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLlama must be used inside LlamaProvider');
  return v;
}
