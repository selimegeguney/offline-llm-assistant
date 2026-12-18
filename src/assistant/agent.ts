import { APP_NAME } from '../config';
import { translate, type Lang } from '../i18n';
import { generate, type GenStats, type LlmMessage } from '../llm/engine';
import { retrieve, type Retrieved, type RetrievalMode } from '../rag/rag';
import { CALENDAR_TOOLS, runCalendarTool, ymd } from '../tools/calendar';

// Orchestrates one assistant turn:
//   1) retrieve relevant notes (RAG) and put them in the system prompt
//   2) let the model answer or call calendar tools
//   3) if it called tools, run them locally and ask the model for the final answer

export type AgentSettings = { useNotes: boolean; useCalendar: boolean; lang: Lang };

/** Asks the user to approve a tool call that changes their data. */
export type ConfirmTool = (call: { name: string; arguments: string }) => Promise<boolean>;

// Tools that write to the user's data run only after the user approves them:
// small models call tools by mistake, and note text can steer the model.
const NEEDS_CONFIRMATION = new Set(['create_event']);

export type ToolTrace = { name: string; arguments: string; result?: unknown; error?: string; declined?: boolean };

export type AgentTurn = {
  text: string;
  sources: Retrieved[];
  retrievalMode?: RetrievalMode;
  retrievalMs?: number;
  tools: ToolTrace[];
  stats: GenStats[]; // one entry per model call
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const LANG_NAMES: Record<Lang, string> = { en: 'English', pl: 'Polish', tr: 'Turkish' };

// The system prompt is always English (small models follow English instructions
// most reliably); the model is told to answer in the user's language.
function systemPrompt(settings: AgentSettings, sources: Retrieved[]) {
  const now = new Date();
  const lines = [
    `You are ${APP_NAME}, a privacy-focused personal assistant running fully offline on the user’s phone. If asked your name, say you are ${APP_NAME}.`,
    `Always reply in the language the user writes in (the app language is ${LANG_NAMES[settings.lang]}). Be short and clear. Never make things up.`,
    `Today is ${WEEKDAYS[now.getDay()]}, ${ymd(now)}, time ${now.toTimeString().slice(0, 5)}.`,
  ];
  if (settings.useCalendar) {
    // Small models are bad at date arithmetic, so spell out the coming week.
    const week = Array.from({ length: 8 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      const tag = i === 0 ? ' (today)' : i === 1 ? ' (tomorrow)' : '';
      return `${WEEKDAYS[d.getDay()]}${tag} = ${ymd(d)}`;
    });
    lines.push(
      'For calendar questions use the list_events tool; to add an event use create_event.',
      `Upcoming days: ${week.join(', ')}.`,
      'Take the event title from the user’s own words, in their language.',
    );
  }
  if (sources.length) {
    lines.push('', 'Relevant excerpts from the user’s notes (base your answer on them):');
    sources.forEach((s, i) => lines.push(`[${i + 1}] (${s.title}) ${s.text}`));
  }
  return lines.join('\n');
}

export type ChatHistoryItem = { role: 'user' | 'assistant'; content: string };

export async function runAgentTurn(
  history: ChatHistoryItem[],
  userText: string,
  settings: AgentSettings,
  onText: (fullText: string) => void,
  confirmTool: ConfirmTool,
): Promise<AgentTurn> {
  const turn: AgentTurn = { text: '', sources: [], tools: [], stats: [] };

  if (settings.useNotes) {
    const t0 = Date.now();
    const r = await retrieve(userText, 3);
    turn.sources = r.hits;
    turn.retrievalMode = r.mode;
    turn.retrievalMs = Date.now() - t0;
  }

  const messages: LlmMessage[] = [
    { role: 'system', content: systemPrompt(settings, turn.sources) },
    ...history.slice(-6), // keep the context window small on-device
    { role: 'user', content: userText },
  ];

  let streamed = '';
  const stream = (tok: string) => {
    streamed += tok;
    // Hide raw tool-call markup while the model is emitting it.
    if (!/^\s*(\{|<tool_call>|\[)/.test(streamed)) onText(streamed);
  };

  const first = await generate(messages, {
    tools: settings.useCalendar ? CALENDAR_TOOLS : undefined,
    onToken: stream,
  });
  turn.stats.push(first.stats);

  if (!first.toolCalls.length) {
    turn.text = first.text;
    onText(turn.text);
    return turn;
  }

  onText(translate(settings.lang, 'chat.checkingCalendar'));
  messages.push({
    role: 'assistant',
    content: first.text,
    tool_calls: first.toolCalls.map((c, i) => ({
      type: 'function',
      id: c.id ?? `call_${i}`,
      function: { name: c.name, arguments: c.arguments },
    })),
  });
  for (const [i, call] of first.toolCalls.entries()) {
    const trace: ToolTrace = { name: call.name, arguments: call.arguments };
    try {
      if (NEEDS_CONFIRMATION.has(call.name) && !(await confirmTool(call))) {
        trace.declined = true;
        trace.error = 'The user declined this action. Nothing was changed.';
      } else {
        trace.result = await runCalendarTool(call.name, call.arguments);
      }
    } catch (e) {
      trace.error = String(e);
    }
    turn.tools.push(trace);
    messages.push({
      role: 'tool',
      tool_call_id: call.id ?? `call_${i}`,
      content: JSON.stringify(trace.error ? { error: trace.error } : trace.result),
    });
  }

  streamed = '';
  const final = await generate(messages, { onToken: (t) => onText((streamed += t)) });
  turn.stats.push(final.stats);
  turn.text = final.text;
  onText(turn.text);
  return turn;
}
