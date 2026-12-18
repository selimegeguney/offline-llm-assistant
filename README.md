<p align="center"><img src="assets/icon.png" width="96" /></p>

# Zorza

**Zorza** (Polish for *dawn*) is a privacy-first personal assistant that runs **entirely on the phone** (iOS, Expo + React Native + llama.cpp),
together with a comparative study of small language models on mobile hardware — bachelor thesis project.

<p align="center">
  <img src="docs/screenshots/v4-editorial/01-assistant-light.png" width="200" />
  <img src="docs/screenshots/v4-editorial/02-assistant-dark.png" width="200" />
  <img src="docs/screenshots/v4-editorial/03-models.png" width="200" />
  <img src="docs/screenshots/v4-editorial/04-benchmark.png" width="200" />
</p>

<p align="center">
  <img src="docs/screenshots/v4-editorial/ink-theme-transition.gif" width="260" /><br/>
  <sub>Theme switch with an ink-spread transition</sub>
</p>

## Features

| Tab | What it does |
|---|---|
| **Assistant** | Streaming chat. Answers questions from your notes (RAG) and reads/creates calendar events via tool calling. Shows time-to-first-token and tokens/s for every reply. |
| **Notes** | Notes stored in SQLite, chunked and indexed on save. Semantic search when an embedding model is present, BM25 keyword search otherwise. |
| **Models** | 14 chat models (Qwen 2.5, Llama 3.2, Gemma 3, Phi-4-mini; Q4_K_M / Q5_K_M / Q8_0) + EmbeddingGemma. Download, delete and switch models in-app. |
| **Benchmark** | Fixed prompt set (English, Polish, Turkish; 6 categories) with cold load, warm-up run and repetitions. Results are stored in SQLite and exported as CSV. |

- **UI languages:** English (default), Polish, Turkish — selectable in Settings. The assistant replies in the language you write in.
- **Editorial design:** warm paper / ink palette with one orange accent, Manrope headlines with JetBrains Mono figures (five display typefaces selectable in Settings) and Inter for UI text.
- **Light and dark mode** (or follow the system); switching spreads the new theme across the screen like ink.

After a model has been downloaded once from Hugging Face, no data ever leaves the device.

## Architecture

```
src/
  app/                 Expo Router screens (tabs, note editor, model picker, settings)
  i18n/                Translations (en, pl, tr) and language provider
  llm/engine.ts        llama.rn contexts: loading, generation, embeddings, timing metrics
  llm/models.ts        Model catalog (URL, size, quantization)
  assistant/agent.ts   Orchestrator: RAG → LLM → tool call → final answer
  rag/rag.ts           Chunking, embedding / BM25 retrieval
  tools/calendar.ts    list_events / create_event tools (expo-calendar)
  bench/               Benchmark prompt set, runner, CSV export
  db/database.ts       SQLite schema (notes, chunks, benchmark results, settings)
  ui/                  Design tokens, shared components, ink-spread theme transition
analysis/analyze.py    CSV → summary tables and thesis figures
scripts/               App icon generator
docs/screenshots/      Screenshots for the thesis
```

## Development

Requirements: macOS, Xcode, Node, CocoaPods. **Expo Go cannot be used** — llama.rn ships native code,
so the app runs as an Expo *development build*.

```bash
npm install
npx expo run:ios                     # build and run on the simulator
npx expo run:ios --device            # install on a USB-connected iPhone
npx expo start --dev-client          # JS dev server only (after a build)
```

Checks: `npx tsc --noEmit` and `npx eslint src`.

> Performance measurements must be taken on a **real device** — the simulator uses the Mac's CPU/GPU.

## Analysis

Put CSV files exported from the app into `analysis/data/`:

```bash
python3 -m venv analysis/.venv && analysis/.venv/bin/pip install -r analysis/requirements.txt
analysis/.venv/bin/python analysis/analyze.py
```

Outputs in `analysis/out/`: `ozet.csv` (mean ± std per model), `dil_karsilastirma.csv` (per-language comparison),
`ciktilar.csv` (model outputs for quality scoring), `uretim_hizi.png`, `ttft_prompt.png`.

## Regenerating the app icon

```bash
analysis/.venv/bin/python scripts/generate_icons.py
```
